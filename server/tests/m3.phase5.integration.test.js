import { jest } from '@jest/globals';
import request from 'supertest';

jest.unstable_mockModule('../src/jobs/queue.js', () => ({
  queues: {
    analytics: { add: jest.fn() },
    notifications: { add: jest.fn() },
  },
  createWorker: jest.fn(),
  shutdownQueues: jest.fn(),
}));

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/modules/users/index.js');
const { EmailVerificationToken, hashPassword, hashToken, signAccessToken } =
  await import('../src/modules/auth/index.js');
const { emailService } = await import('../src/modules/notifications/index.js');
const { AnalyticsSnapshot, invalidateAnalyticsCache } =
  await import('../src/modules/analytics/index.js');
const { analyticsJobs } = await import('../src/jobs/analytics.jobs.js');

describe('M3 Phase 5 Email Verification (AUTH-8), Analytics Tuning & Integration Flows', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await invalidateAnalyticsCache();
    await AnalyticsSnapshot.deleteMany({});
  });

  test('AUTH-8 issues verification token on register, rejects invalid/reused tokens, verifies email, and supports resend', async () => {
    let capturedToken = null;
    const verifyEmailSpy = jest
      .spyOn(emailService, 'sendEmailVerificationEmail')
      .mockImplementation(async ({ verificationToken }) => {
        capturedToken = verificationToken;
        return { mocked: true };
      });
    jest.spyOn(emailService, 'sendWelcomeEmail').mockResolvedValue({});

    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Verify User',
      email: 'verify@org.in',
      password: 'Password1!',
      requestedRole: 'trainee',
    });
    expect(regRes.status).toBe(201);
    expect(verifyEmailSpy).toHaveBeenCalledTimes(1);
    expect(capturedToken).toBeTruthy();

    const userId = regRes.body.data.id;
    const tokenDoc = await EmailVerificationToken.findOne({ user: userId });
    expect(tokenDoc).toBeTruthy();
    expect(tokenDoc.toJSON().tokenHash).toBeUndefined();

    // Invalid token rejected
    const invalidRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: 'wrong-token-value' });
    expect(invalidRes.status).toBe(400);

    // Approve and test resend invalidating older unused token
    await User.updateOne({ _id: userId }, { $set: { status: 'approved' } });
    const approvedUser = await User.findById(userId);
    const { token: userAccessToken } = signAccessToken(approvedUser);

    const oldToken = capturedToken;
    const resendRes = await request(app)
      .post('/api/v1/auth/resend-verification')
      .set('Authorization', `Bearer ${userAccessToken}`)
      .send({});
    expect(resendRes.status).toBe(200);
    expect(resendRes.body.data.sent).toBe(true);
    expect(capturedToken).not.toBe(oldToken);

    // Old token is marked used and fails
    const oldRes = await request(app).post('/api/v1/auth/verify-email').send({ token: oldToken });
    expect(oldRes.status).toBe(400);

    // New token verifies email
    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: capturedToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.emailVerified).toBe(true);

    const verifiedUser = await User.findById(userId).lean();
    expect(verifiedUser.emailVerified).toBe(true);

    // Reusing verified token fails
    const replayRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: capturedToken });
    expect(replayRes.status).toBe(400);

    // Resend once already verified returns alreadyVerified: true
    const afterResend = await request(app)
      .post('/api/v1/auth/resend-verification')
      .set('Authorization', `Bearer ${userAccessToken}`)
      .send({});
    expect(afterResend.status).toBe(200);
    expect(afterResend.body.data).toEqual({ alreadyVerified: true, sent: false });

    // Expired token is rejected
    const expiredRaw = 'expired-token-sample-123';
    await EmailVerificationToken.create({
      user: userId,
      tokenHash: hashToken(expiredRaw),
      expiresAt: new Date(Date.now() - 1000),
    });
    const expiredRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: expiredRaw });
    expect(expiredRes.status).toBe(400);
  });

  test('integrated auth, admin approval, profile, notifications, and tuned analytics indexes work together', async () => {
    const indexes = User.schema.indexes();
    expect(
      indexes.some(([fields]) => fields.isDeleted === 1 && fields.status === 1 && fields.role === 1)
    ).toBe(true);

    const passwordHash = await hashPassword('Password1!');
    const admin = await User.create({
      name: 'P5 Admin',
      email: 'p5-admin@org.in',
      passwordHash,
      role: 'admin',
      status: 'approved',
      emailVerified: true,
    });
    const { token: adminToken } = signAccessToken(admin);

    jest.spyOn(emailService, 'sendMail').mockResolvedValue({});
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'P5 User',
      email: 'p5-user@org.in',
      password: 'Password1!',
      requestedRole: 'trainee',
    });
    expect(reg.status).toBe(201);

    const approve = await request(app)
      .patch(`/api/v1/admin/users/${reg.body.data.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(approve.status).toBe(200);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'p5-user@org.in', password: 'Password1!' });
    expect(login.status).toBe(200);
    const traineeToken = login.body.data.accessToken;

    const prof = await request(app)
      .put('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ headline: 'Integration Officer' });
    expect(prof.status).toBe(200);
    expect(prof.body.data.completeness).toBeGreaterThan(0);

    const notif = await request(app)
      .get('/api/v1/notifications?unread=true')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(notif.status).toBe(200);
    expect(notif.body.meta.unreadCount).toBe(1);

    const overview = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.users).toEqual({
      trainee: 1,
      trainer: 0,
      admin: 1,
      pending: 0,
    });

    const snap = await analyticsJobs.nightlySnapshot({ data: { date: '2026-12-06' } });
    expect(snap.overview.users.trainee).toBe(1);
  });
});
