import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { hashPassword, signAccessToken, verifyPassword } from '../src/modules/auth/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Competency } from '../src/modules/competency/index.js';

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

async function createUser({
  name = 'Test User',
  email = 'u@org.in',
  role = 'trainee',
  status = 'approved',
} = {}) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status });
}

describe('M3 Phase 2 Profiles, Upload Abuse & Security Hardening', () => {
  test('password hashing uses scrypt, stays compatible with legacy bcrypt, blocks plaintext saves and password reuse', async () => {
    const scryptHash = await hashPassword('Password1!');
    expect(scryptHash.startsWith('$scrypt$')).toBe(true);
    await expect(verifyPassword('Password1!', scryptHash)).resolves.toBe(true);

    const legacyBcrypt = await bcrypt.hash('Password1!', 4);
    await expect(verifyPassword('Password1!', legacyBcrypt)).resolves.toBe(true);

    const plaintextUser = new User({
      name: 'Plain Text',
      email: 'plain@org.in',
      passwordHash: 'Password1!',
      role: 'trainee',
      status: 'approved',
    });
    await expect(plaintextUser.save()).rejects.toThrow(/must be hashed/);

    const user = await createUser({ email: 'reuse@org.in' });
    const { token } = signAccessToken(user);
    const reuseRes = await request(app)
      .patch('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Password1!', newPassword: 'Password1!' });
    expect(reuseRes.status).toBe(422);
    expect(reuseRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('immediate access token invalidation on admin suspension', async () => {
    const admin = await createUser({ email: 'adm2@org.in', role: 'admin' });
    const trainee = await createUser({ email: 'susp@org.in', role: 'trainee' });
    const { token: adminToken } = signAccessToken(admin);
    const { token: traineeToken } = signAccessToken(trainee);

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${trainee.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'suspended' });
    expect(suspendRes.status).toBe(200);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(meRes.status).toBe(401);
  });

  test('profiles CRUD, sub-resources, completeness hook, and certificate role restriction', async () => {
    const trainee = await createUser({ email: 'prof@org.in', role: 'trainee' });
    const admin = await createUser({ email: 'profadm@org.in', role: 'admin' });
    const { token: traineeToken } = signAccessToken(trainee);
    const { token: adminToken } = signAccessToken(admin);

    const initRes = await request(app)
      .get('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(initRes.status).toBe(200);
    expect(initRes.body.data.completeness).toBe(0);

    const putRes = await request(app)
      .put('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({
        headline: '<b>Data Analyst</b>',
        bio: '<script>alert(1)</script>Public sector analyst.',
        location: 'Pune',
        interests: ['Python', 'SQL'],
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.headline).toBe('Data Analyst');
    expect(putRes.body.data.bio).toBe('Public sector analyst.');
    expect(putRes.body.data.completeness).toBe(35);

    const qualRes = await request(app)
      .post('/api/v1/profiles/me/qualifications')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ degree: 'MSc Statistics', institution: 'Pune Univ', year: 2020 });
    expect(qualRes.status).toBe(201);

    const expRes = await request(app)
      .post('/api/v1/profiles/me/experience')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({
        title: 'Analyst',
        organization: 'Training Dept',
        from: '2021-01-01T00:00:00.000Z',
      });
    expect(expRes.status).toBe(201);

    const skillRes = await request(app)
      .post('/api/v1/profiles/me/skills')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ name: 'SQL', level: 'advanced' });
    expect(skillRes.status).toBe(201);

    const certRes = await request(app)
      .post('/api/v1/profiles/me/certificates')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({
        title: 'Data Pro',
        issuer: 'Gov Institute',
        fileKey: `certificate/${trainee.id}/cert.pdf`,
        fileUrl: 'https://cdn.example.org/cert.pdf',
      });
    expect(certRes.status).toBe(201);

    const afterRes = await request(app)
      .get('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(afterRes.body.data.completeness).toBe(90);

    // Admin cannot post to /profiles/me/certificates (API.md §14: T, R only)
    const adminCertRes = await request(app)
      .post('/api/v1/profiles/me/certificates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Admin Cert' });
    expect(adminCertRes.status).toBe(403);
  });

  test('upload-abuse checks reject foreign file keys, fake MIME magic bytes, and unsafe URLs', async () => {
    const trainee = await createUser({ email: 'u1@org.in', role: 'trainee' });
    const other = await createUser({ email: 'u2@org.in', role: 'trainee' });
    const { token } = signAccessToken(trainee);

    const spoofKeyRes = await request(app)
      .patch('/api/v1/profiles/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .send({ avatarKey: `avatar/${other.id}/steal.png` });
    expect(spoofKeyRes.status).toBe(403);

    const unsafeUrlRes = await request(app)
      .patch('/api/v1/profiles/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .send({ avatarUrl: 'javascript:alert(1)' });
    expect(unsafeUrlRes.status).toBe(422);

    const fakeMimeRes = await request(app)
      .patch('/api/v1/profiles/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', Buffer.from('<html>not a png</html>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(fakeMimeRes.status).toBe(415);
    expect(fakeMimeRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const validUploadRes = await request(app)
      .patch('/api/v1/profiles/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', VALID_PNG_BUFFER, {
        filename: 'avatar.png',
        contentType: 'image/png',
      });
    expect(validUploadRes.status).toBe(200);
    expect(validUploadRes.body.data.avatarKey).toContain(`avatar/${trainee.id}/`);
  });

  test('public profile enforces trainee/trainer visibility rules and attaches trainer competencies', async () => {
    const trainee1 = await createUser({ name: 'T1', email: 't1@org.in', role: 'trainee' });
    const trainee2 = await createUser({ name: 'T2', email: 't2@org.in', role: 'trainee' });
    const trainer = await createUser({ name: 'Rahul', email: 'tr@org.in', role: 'trainer' });

    const subject = await Subject.create({ name: 'Data Analytics', code: 'DA101' });
    await Competency.create({
      trainer: trainer._id,
      subject: subject._id,
      proficiency: 5,
      yearsOfExperience: 7,
      verified: true,
    });

    const { token: t1Token } = signAccessToken(trainee1);
    const { token: trainerToken } = signAccessToken(trainer);

    // Trainee cannot view another trainee's profile
    const blocked = await request(app)
      .get(`/api/v1/profiles/${trainee2.id}`)
      .set('Authorization', `Bearer ${t1Token}`);
    expect(blocked.status).toBe(403);

    // Trainer can view trainee profile
    const trainerViewsTrainee = await request(app)
      .get(`/api/v1/profiles/${trainee2.id}`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(trainerViewsTrainee.status).toBe(200);
    expect(trainerViewsTrainee.body.data.user.name).toBe('T2');

    // Any authenticated user can view trainer public profile + competencies
    const traineeViewsTrainer = await request(app)
      .get(`/api/v1/profiles/${trainer.id}`)
      .set('Authorization', `Bearer ${t1Token}`);
    expect(traineeViewsTrainer.status).toBe(200);
    expect(traineeViewsTrainer.body.data.user.role).toBe('trainer');
    expect(traineeViewsTrainer.body.data.competencies).toHaveLength(1);
    expect(traineeViewsTrainer.body.data.competencies[0].proficiency).toBe(5);
  });
});
