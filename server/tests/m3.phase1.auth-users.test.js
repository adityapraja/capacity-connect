import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { RefreshToken, hashPassword, signAccessToken } from '../src/modules/auth/index.js';
import { emailService } from '../src/modules/notifications/index.js';
import { auditService } from '../src/modules/audit/index.js';

async function createUser({
  name = 'Test User',
  email = 'user@org.in',
  password = 'Password1!',
  role = 'trainee',
  status = 'approved',
} = {}) {
  const passwordHash = await hashPassword(password, 4);
  return User.create({ name, email, passwordHash, role, status });
}

function extractSessionCookies(res) {
  const cookies = res.headers['set-cookie'] || [];
  const refreshCookie = cookies.find(c => c.startsWith('refreshToken='));
  const csrfCookie = cookies.find(c => c.startsWith('cc_csrf='));
  const csrfValue = csrfCookie ? csrfCookie.split(';')[0].split('=')[1] : '';
  return {
    refreshCookie,
    csrfCookie,
    csrfValue,
    cookieHeader: [refreshCookie, csrfCookie].filter(Boolean),
  };
}

function extractRefreshCookie(res) {
  return extractSessionCookies(res).refreshCookie;
}

describe('M3 Phase 1 Auth & Admin Users Integration', () => {
  let approveEmailSpy;
  let rejectEmailSpy;
  let resetEmailSpy;
  let auditSpy;

  beforeEach(() => {
    approveEmailSpy = jest.spyOn(emailService, 'sendAccountApprovedEmail').mockResolvedValue({});
    rejectEmailSpy = jest.spyOn(emailService, 'sendAccountRejectedEmail').mockResolvedValue({});
    resetEmailSpy = jest.spyOn(emailService, 'sendPasswordResetEmail').mockResolvedValue({});
    auditSpy = jest.spyOn(auditService, 'log').mockResolvedValue({ stub: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('signup creates pending account, blocks login with ACCOUNT_PENDING, and allows login after admin approval', async () => {
    const invalidRoleRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Bad Role',
      email: 'bad@org.in',
      password: 'Password1!',
      requestedRole: 'admin',
    });
    expect(invalidRoleRes.status).toBe(422);
    expect(invalidRoleRes.body.error.code).toBe('VALIDATION_ERROR');

    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Anita Sharma',
      email: 'Anita@Org.in',
      password: 'Password1!',
      organization: 'Dept of Training',
      requestedRole: 'trainee',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.status).toBe('pending');
    const userId = regRes.body.data.id;

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Anita Duplicate',
      email: 'anita@org.in',
      password: 'Password1!',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_EXISTS');

    const pendingLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'anita@org.in',
      password: 'Password1!',
    });
    expect(pendingLogin.status).toBe(403);
    expect(pendingLogin.body.error.code).toBe('ACCOUNT_PENDING');

    const admin = await createUser({ email: 'admin@org.in', role: 'admin', status: 'approved' });
    const { token: adminToken } = signAccessToken(admin);

    const approveRes = await request(app)
      .patch(`/api/v1/admin/users/${userId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'trainer' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('approved');
    expect(approveRes.body.data.role).toBe('trainer');
    expect(approveEmailSpy).toHaveBeenCalledTimes(1);
    expect(auditSpy).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.approve' }));

    const okLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'anita@org.in',
      password: 'Password1!',
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.accessToken).toBeDefined();
    expect(okLogin.body.data.user.role).toBe('trainer');
    expect(extractRefreshCookie(okLogin)).toBeDefined();
  });

  test('refresh token rotation revokes entire family on token reuse and logout blacklists access jti', async () => {
    await createUser({ email: 'rot@org.in', role: 'trainee', status: 'approved' });
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rot@org.in', password: 'Password1!' });

    const firstSession = extractSessionCookies(loginRes);
    const firstAccess = loginRes.body.data.accessToken;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${firstAccess}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('rot@org.in');

    // Missing CSRF header must be rejected with 403
    const missingCsrf = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstSession.cookieHeader);
    expect(missingCsrf.status).toBe(403);

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstSession.cookieHeader)
      .set('x-csrf-token', firstSession.csrfValue);
    expect(refreshRes.status).toBe(200);
    const secondSession = extractSessionCookies(refreshRes);
    expect(secondSession.refreshCookie).toBeDefined();
    expect(secondSession.refreshCookie).not.toBe(firstSession.refreshCookie);

    // Replaying firstCookie must revoke the family
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstSession.cookieHeader)
      .set('x-csrf-token', firstSession.csrfValue);
    expect(replayRes.status).toBe(401);

    // Now even secondCookie in that family is revoked
    const afterReplayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', secondSession.cookieHeader)
      .set('x-csrf-token', secondSession.csrfValue);
    expect(afterReplayRes.status).toBe(401);

    // Logout blacklists the access token jti
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${firstAccess}`);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${firstAccess}`);
    expect(meAfterLogout.status).toBe(401);
  });

  test('locks account after 5 failed logins and supports forgot/reset/change password', async () => {
    await createUser({ email: 'lock@org.in', password: 'Password1!', status: 'approved' });

    for (let i = 0; i < 5; i += 1) {
      const bad = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'lock@org.in', password: 'WrongPassword1!' });
      expect(bad.status).toBe(401);
    }

    const locked = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'lock@org.in', password: 'Password1!' });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('RATE_LIMITED');

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'lock@org.in' });
    expect(forgotRes.status).toBe(200);
    expect(resetEmailSpy).toHaveBeenCalledTimes(1);
    const { resetToken } = resetEmailSpy.mock.calls[0][0];

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, password: 'NewPassword2!' });
    expect(resetRes.status).toBe(200);

    const loginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'lock@org.in', password: 'NewPassword2!' });
    expect(loginNew.status).toBe(200);

    const changeRes = await request(app)
      .patch('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${loginNew.body.data.accessToken}`)
      .send({ currentPassword: 'NewPassword2!', newPassword: 'ChangedPass3!' });
    expect(changeRes.status).toBe(200);
  });

  test('enforces admin RBAC and supports reject, role change, suspend, bulk-approve, and soft delete', async () => {
    const admin = await createUser({ email: 'adm@org.in', role: 'admin', status: 'approved' });
    const trainee = await createUser({ email: 'trn@org.in', role: 'trainee', status: 'approved' });
    const pending1 = await createUser({ email: 'p1@org.in', role: 'trainee', status: 'pending' });
    const pending2 = await createUser({ email: 'p2@org.in', role: 'trainer', status: 'pending' });
    const toReject = await createUser({ email: 'rej@org.in', role: 'trainee', status: 'pending' });

    const { token: traineeToken } = signAccessToken(trainee);
    const { token: adminToken } = signAccessToken(admin);

    const forbidden = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');

    const pendingRes = await request(app)
      .get('/api/v1/admin/users/pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.data).toHaveLength(3);

    const rejectRes = await request(app)
      .patch(`/api/v1/admin/users/${toReject.id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Incomplete organization details' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('rejected');
    expect(rejectEmailSpy).toHaveBeenCalledTimes(1);

    const bulkRes = await request(app)
      .post('/api/v1/admin/users/bulk-approve')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ids: [pending1.id, pending2.id] });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.data.approvedCount).toBe(2);

    // Log trainee in so we can verify role change revokes refresh tokens
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'trn@org.in', password: 'Password1!' });
    const roleRes = await request(app)
      .patch(`/api/v1/admin/users/${trainee.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'trainer' });
    expect(roleRes.status).toBe(200);
    expect(roleRes.body.data.role).toBe('trainer');
    const activeTokens = await RefreshToken.countDocuments({ user: trainee._id, revokedAt: null });
    expect(activeTokens).toBe(0);

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${trainee.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'suspended' });
    expect(suspendRes.status).toBe(200);

    const suspendedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'trn@org.in', password: 'Password1!' });
    expect(suspendedLogin.status).toBe(403);
    expect(suspendedLogin.body.error.code).toBe('ACCOUNT_SUSPENDED');

    const deleteRes = await request(app)
      .delete(`/api/v1/admin/users/${trainee.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);

    const afterDelete = await request(app)
      .get(`/api/v1/admin/users/${trainee.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(afterDelete.status).toBe(404);
  });
});
