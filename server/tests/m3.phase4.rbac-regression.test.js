import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';

const FAKE_ID = () => new mongoose.Types.ObjectId().toString();

describe('M3 Phase 4B Cross-Module RBAC Regression Suite', () => {
  let sharedHash;
  let tokens;

  beforeAll(async () => {
    sharedHash = await hashPassword('Password1!');
  });

  beforeEach(async () => {
    const createUser = role =>
      User.create({
        name: `${role} user`,
        email: `rbac-${role}-${Date.now()}-${Math.random().toString(16).slice(2)}@org.in`,
        passwordHash: sharedHash,
        role,
        status: 'approved',
      });

    const [trainee, trainer, admin] = await Promise.all([
      createUser('trainee'),
      createUser('trainer'),
      createUser('admin'),
    ]);
    tokens = {
      trainee: signAccessToken(trainee).token,
      trainer: signAccessToken(trainer).token,
      admin: signAccessToken(admin).token,
    };
  });

  const adminOnlyEndpoints = [
    ['get', '/api/v1/admin/users', null],
    ['get', '/api/v1/admin/users/pending', null],
    ['patch', `/api/v1/admin/users/${FAKE_ID()}/approve`, {}],
    ['patch', `/api/v1/admin/users/${FAKE_ID()}/reject`, { reason: 'no' }],
    ['patch', `/api/v1/admin/users/${FAKE_ID()}/role`, { role: 'trainer' }],
    ['patch', `/api/v1/admin/users/${FAKE_ID()}/status`, { status: 'suspended' }],
    ['get', '/api/v1/admin/analytics/overview', null],
    ['get', '/api/v1/admin/analytics/enrollments', null],
    ['get', '/api/v1/admin/analytics/assessments', null],
    ['get', '/api/v1/admin/analytics/participation', null],
    ['get', '/api/v1/admin/analytics/feedback', null],
    ['get', '/api/v1/admin/analytics/certifications', null],
    ['get', '/api/v1/admin/reports/users/export?format=csv', null],
    ['get', '/api/v1/admin/audit-logs', null],
    ['post', '/api/v1/subjects', { name: 'Subj', code: 'SUB1' }],
    [
      'post',
      '/api/v1/announcements',
      { title: 'Notice', body: 'Hello world', type: 'announcement' },
    ],
    ['get', '/api/v1/competency/matrix', null],
    ['get', '/api/v1/enrollments', null],
    ['delete', `/api/v1/feedback/${FAKE_ID()}`, null],
    ['post', `/api/v1/certificates/${FAKE_ID()}/revoke`, { reason: 'Test revoke' }],
  ];

  test.each(adminOnlyEndpoints)(
    'admin-only %s %s rejects unauthenticated (401) and non-admin (403)',
    async (method, path, body) => {
      const unauthReq = request(app)[method](path);
      const unauth = await (body ? unauthReq.send(body) : unauthReq);
      expect(unauth.status).toBe(401);

      for (const role of ['trainee', 'trainer']) {
        const req = request(app)[method](path).set('Authorization', `Bearer ${tokens[role]}`);
        const res = await (body ? req.send(body) : req);
        expect(res.status).toBe(403);
      }
    }
  );

  const trainerOrAdminEndpoints = [
    ['get', '/api/v1/library-items/mine', null],
    ['post', '/api/v1/questionnaires', { title: 'Q1' }],
    ['get', `/api/v1/courses/${FAKE_ID()}/participants`, null],
    ['get', `/api/v1/questionnaires/${FAKE_ID()}/attempts`, null],
    ['get', `/api/v1/feedback/summary?targetType=course&targetId=${FAKE_ID()}`, null],
    ['get', '/api/v1/trainer/dashboard/summary', null],
    ['get', `/api/v1/trainer/questionnaires/${FAKE_ID()}/participation`, null],
    ['get', `/api/v1/trainer/questionnaires/${FAKE_ID()}/performance`, null],
    ['get', `/api/v1/trainer/questionnaires/${FAKE_ID()}/trainee-results`, null],
    ['get', `/api/v1/trainer/questionnaires/${FAKE_ID()}/export`, null],
    ['post', '/api/v1/certificates/issue', { enrollmentId: FAKE_ID() }],
    ['get', `/api/v1/certificates/questionnaires/${FAKE_ID()}/export`, null],
    ['post', `/api/v1/certificates/questionnaires/${FAKE_ID()}/import`, { csv: 'a,b' }],
  ];

  test.each(trainerOrAdminEndpoints)(
    'trainer/admin %s %s rejects unauthenticated (401) and trainee (403)',
    async (method, path, body) => {
      const unauthReq = request(app)[method](path);
      const unauth = await (body ? unauthReq.send(body) : unauthReq);
      expect(unauth.status).toBe(401);

      const req = request(app)[method](path).set('Authorization', `Bearer ${tokens.trainee}`);
      const traineeRes = await (body ? req.send(body) : req);
      expect(traineeRes.status).toBe(403);
    }
  );

  const traineeOnlyEndpoints = [
    ['post', `/api/v1/courses/${FAKE_ID()}/enrollments`, {}],
    ['get', '/api/v1/enrollments/me', null],
    ['get', '/api/v1/attempts/me', null],
    ['post', `/api/v1/questionnaires/${FAKE_ID()}/attempts`, {}],
    ['post', '/api/v1/feedback', { targetType: 'course', targetId: FAKE_ID(), rating: 5 }],
    ['get', '/api/v1/certificates/me', null],
  ];

  test.each(traineeOnlyEndpoints)(
    'trainee-only %s %s rejects unauthenticated (401) and trainer/admin (403)',
    async (method, path, body) => {
      const unauthReq = request(app)[method](path);
      const unauth = await (body ? unauthReq.send(body) : unauthReq);
      expect(unauth.status).toBe(401);

      for (const role of ['trainer', 'admin']) {
        const req = request(app)[method](path).set('Authorization', `Bearer ${tokens[role]}`);
        const res = await (body ? req.send(body) : req);
        expect(res.status).toBe(403);
      }
    }
  );

  const authenticatedSharedEndpoints = [
    ['get', '/api/v1/auth/me', null],
    ['post', '/api/v1/auth/resend-verification', {}],
    ['get', '/api/v1/profiles/me', null],
    ['get', '/api/v1/notifications', null],
    ['get', '/api/v1/feedback', null],
    ['get', '/api/v1/library-items', null],
    ['get', '/api/v1/questionnaires', null],
    ['get', '/api/v1/competency/recommendations', null],
    ['get', `/api/v1/certificates/${FAKE_ID()}`, null],
    [
      'post',
      '/api/v1/uploads/presign',
      { purpose: 'avatar', mimeType: 'image/png', sizeBytes: 100 },
    ],
  ];

  test.each(authenticatedSharedEndpoints)(
    'shared authenticated %s %s rejects unauthenticated requests with 401',
    async (method, path, body) => {
      const req = request(app)[method](path);
      const unauth = await (body ? req.send(body) : req);
      expect(unauth.status).toBe(401);
    }
  );
});
