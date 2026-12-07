import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { Certificate, certificateService } from '../src/modules/certificates/index.js';
import { certificateJobs } from '../src/jobs/certificate.jobs.js';
import { Notification } from '../src/modules/notifications/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';

async function createApprovedUser({ name, email, role }) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status: 'approved' });
}

describe('Phase 5 M2 - Certificate Flow Integration', () => {
  let adminToken;
  let trainerToken;
  let traineeToken;
  let adminId;
  let trainerId;
  let traineeId;
  let subjectId;
  let courseId;
  const createdQnrIds = [];

  async function seedCourseAndUsers() {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    const admin = await createApprovedUser({
      name: 'Cert Admin',
      email: `cert-admin-${suffix}@org.in`,
      role: 'admin',
    });
    adminId = admin._id;
    adminToken = signAccessToken(admin).token;

    const trainer = await createApprovedUser({
      name: 'Cert Trainer',
      email: `cert-trainer-${suffix}@org.in`,
      role: 'trainer',
    });
    trainerId = trainer._id;
    trainerToken = signAccessToken(trainer).token;

    const trainee = await createApprovedUser({
      name: 'Cert Trainee',
      email: `cert-trainee-${suffix}@org.in`,
      role: 'trainee',
    });
    traineeId = trainee._id;
    traineeToken = signAccessToken(trainee).token;

    if (!subjectId) {
      const subject = await Subject.create({
        name: 'Cert Subject',
        code: `CRT${Date.now().toString().slice(-4)}`,
      });
      subjectId = subject._id;
    }

    if (!courseId) {
      const course = await Course.create({
        title: 'Certificate Course',
        slug: `certificate-course-${Date.now()}`,
        description: 'Course for certificate testing',
        subject: subjectId,
        trainers: [trainerId],
        level: 'beginner',
        durationHours: 10,
        startDate: new Date('2026-01-01'),
        endDate: new Date('2027-01-01'),
        capacity: 30,
        passPercentage: 60,
        status: 'published',
        createdBy: adminId,
      });
      courseId = course._id;
    } else {
      await Course.findByIdAndUpdate(courseId, { trainers: [trainerId] });
    }
  }

  async function issueCompletedCourseCertificate() {
    const qnr = await Questionnaire.create({
      title: `Cert Test Questionnaire ${Date.now()}`,
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 5,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    await Question.create({
      questionnaire: qnr._id,
      text: 'Cert Q?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      order: 1,
    });

    const enrollment = await Enrollment.create({
      course: courseId,
      trainee: traineeId,
      status: 'enrolled',
    });

    const startRes = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.attempt._id;

    await request(app)
      .patch(`/api/v1/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({
        answers: [
          { question: startRes.body.data.attempt.questions[0]._id, selectedOptionIds: ['a'] },
        ],
      });

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.attempt.passed).toBe(true);

    await Enrollment.findByIdAndUpdate(enrollment._id, {
      status: 'completed',
      completedAt: new Date(),
    });

    const issueRes = await request(app)
      .post('/api/v1/certificates/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enrollmentId: enrollment._id.toString() });

    return { issueRes, enrollment };
  }

  beforeEach(async () => {
    await seedCourseAndUsers();
  });

  afterEach(async () => {
    await Attempt.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Question.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Questionnaire.deleteMany({ course: courseId });
    await Enrollment.deleteMany({ course: courseId });
    createdQnrIds.length = 0;
  });

  afterAll(async () => {
    await Certificate.deleteMany({ course: courseId });
    await Course.deleteMany({ _id: courseId });
    await Subject.deleteMany({ _id: subjectId });
  });

  test('eligible trainee gets certificate on course completion with PDF and notification', async () => {
    const { issueRes } = await issueCompletedCourseCertificate();

    expect(issueRes.status).toBe(201);
    const cert = issueRes.body.data;
    expect(cert.certificateNo).toMatch(/^CERT-\d{4}-\d{6}$/);
    expect(cert.verificationCode).toMatch(/^[A-F0-9]{12}$/);
    expect(cert.scorePercent).toBe(100);
    expect(cert.pdf).toBeDefined();
    expect(cert.pdf.url).toBeTruthy();
    expect(cert.pdf.key).toBeTruthy();

    const notif = await Notification.findOne({ user: traineeId, type: 'certificate' }).lean();
    expect(notif).toBeTruthy();
  });

  test('certificate verification works publicly and rejects invalid code', async () => {
    const { issueRes } = await issueCompletedCourseCertificate();
    const cert = issueRes.body.data;

    const validRes = await request(app).get(`/api/v1/certificates/verify/${cert.verificationCode}`);
    expect(validRes.status).toBe(200);
    expect(validRes.body.data.valid).toBe(true);
    expect(validRes.body.data.certificate.certificateNo).toBe(cert.certificateNo);

    const invalidRes = await request(app).get('/api/v1/certificates/verify/INVALIDCODE123');
    expect(invalidRes.status).toBe(200);
    expect(invalidRes.body.data.valid).toBe(false);
  });

  test('duplicate issuance prevented', async () => {
    const { enrollment } = await issueCompletedCourseCertificate();
    await expect(certificateService.issueCertificate(enrollment._id)).rejects.toThrow(
      /already issued/
    );
  });

  test('trainee can list and download own certificate; trainer and admin can view', async () => {
    const { issueRes } = await issueCompletedCourseCertificate();
    const certId = issueRes.body.data.id || issueRes.body.data._id;

    const listRes = await request(app)
      .get('/api/v1/certificates/me')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    const dlRes = await request(app)
      .get(`/api/v1/certificates/${certId}/download`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(dlRes.status).toBe(200);
    expect(typeof dlRes.body.data.downloadUrl).toBe('string');

    const trainerView = await request(app)
      .get(`/api/v1/certificates/${certId}`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(trainerView.status).toBe(200);
  });

  test('admin can revoke certificate, trainer cannot, and revoked certificate fails verification', async () => {
    const { issueRes } = await issueCompletedCourseCertificate();
    const cert = issueRes.body.data;
    const certId = cert.id || cert._id;

    const trainerRevoke = await request(app)
      .post(`/api/v1/certificates/${certId}/revoke`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ reason: 'Unauthorized attempt' });
    expect(trainerRevoke.status).toBe(403);

    const adminRevoke = await request(app)
      .post(`/api/v1/certificates/${certId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Fraud detected' });
    expect(adminRevoke.status).toBe(200);
    expect(adminRevoke.body.data.revokedAt).toBeDefined();
    expect(adminRevoke.body.data.revokeReason).toBe('Fraud detected');
    expect(adminRevoke.body.data.revocationHistory).toHaveLength(1);

    const verifyRevoked = await request(app).get(
      `/api/v1/certificates/verify/${cert.verificationCode}`
    );
    expect(verifyRevoked.status).toBe(200);
    expect(verifyRevoked.body.data.valid).toBe(false);
    expect(verifyRevoked.body.data.reason).toBe('Certificate not found or revoked');
  });

  test('admin can list all certificates with filters and certificateJobs sendCertificate notifies trainee', async () => {
    const { issueRes } = await issueCompletedCourseCertificate();
    const certId = issueRes.body.data.id || issueRes.body.data._id;

    const nonAdminRes = await request(app)
      .get('/api/v1/certificates')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(nonAdminRes.status).toBe(403);

    const adminListRes = await request(app)
      .get(`/api/v1/certificates?course=${courseId}&revoked=false`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminListRes.status).toBe(200);
    expect(adminListRes.body.data.length).toBeGreaterThanOrEqual(1);

    const jobResult = await certificateJobs.sendCertificate({ data: { certificateId: certId } });
    expect(jobResult.sent).toBe(true);
  });
});
