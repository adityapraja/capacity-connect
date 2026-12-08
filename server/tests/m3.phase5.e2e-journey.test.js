import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Certificate, certificateService } from '../src/modules/certificates/index.js';
import { AnalyticsSnapshot, invalidateAnalyticsCache } from '../src/modules/analytics/index.js';
import { emailService } from '../src/modules/notifications/index.js';

async function createApprovedUser({ name, email, role }) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status: 'approved' });
}

describe('Cross-Domain End-to-End Platform Journey (M1 + M2 + M3)', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await invalidateAnalyticsCache();
    await AnalyticsSnapshot.deleteMany({});
    await Certificate.deleteMany({});
    await Attempt.deleteMany({});
    await Enrollment.deleteMany({});
    await Question.deleteMany({});
    await Questionnaire.deleteMany({});
    await Course.deleteMany({});
    await Subject.deleteMany({});
  });

  test('runs complete lifecycle: register -> approve -> login -> enroll -> library -> assessment -> feedback -> analytics -> export -> logout', async () => {
    const mailSpy = jest.spyOn(emailService, 'sendAccountApprovedEmail').mockResolvedValue({});
    jest.spyOn(certificateService, 'uploadPDF').mockResolvedValue({
      key: 'certificates/CERT-2026-000001.pdf',
      downloadUrl: 'https://cdn.example.org/CERT-2026-000001.pdf',
    });

    const admin = await createApprovedUser({
      name: 'Platform Admin',
      email: 'e2e-admin@org.in',
      role: 'admin',
    });
    const trainer = await createApprovedUser({
      name: 'Lead Trainer',
      email: 'e2e-trainer@org.in',
      role: 'trainer',
    });
    const { token: adminToken } = signAccessToken(admin);
    const { token: trainerToken } = signAccessToken(trainer);

    // 1. Admin creates Subject and published Course assigned to Trainer
    const subjRes = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Digital Literacy', code: 'DL101', description: 'Core skills' });
    expect(subjRes.status).toBe(201);
    const subjectId = subjRes.body.data.id;

    const courseRes = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Digital Governance Fundamentals',
        description: 'End-to-end training course',
        subject: subjectId,
        trainers: [trainer._id.toString()],
        level: 'beginner',
        durationHours: 10,
        startDate: '2026-01-01T00:00:00.000Z',
        endDate: '2028-01-01T00:00:00.000Z',
        capacity: 50,
        passPercentage: 50,
      });
    expect(courseRes.status).toBe(201);
    const courseId = courseRes.body.data.id;

    const publishCourseRes = await request(app)
      .patch(`/api/v1/courses/${courseId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'published' });
    expect(publishCourseRes.status).toBe(200);

    // 2. Trainee registers, is blocked until approval, gets approved, and logs in
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'E2E Trainee',
      email: 'e2e-trainee@org.in',
      password: 'Password1!',
      requestedRole: 'trainee',
      organization: 'District Cell',
    });
    expect(regRes.status).toBe(201);
    const traineeId = regRes.body.data.id;

    const pendingLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'e2e-trainee@org.in', password: 'Password1!' });
    expect(pendingLogin.status).toBe(403);
    expect(pendingLogin.body.error.code).toBe('ACCOUNT_PENDING');

    const approveRes = await request(app)
      .patch(`/api/v1/admin/users/${traineeId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(approveRes.status).toBe(200);
    expect(mailSpy).toHaveBeenCalled();

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'e2e-trainee@org.in', password: 'Password1!' });
    expect(loginRes.status).toBe(200);
    const traineeToken = loginRes.body.data.accessToken;

    // 3. Trainee builds profile
    const profileRes = await request(app)
      .put('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ headline: 'Program Officer', bio: 'District training focal point' });
    expect(profileRes.status).toBe(200);

    // 4. Trainee enrolls in course -> triggers 'enrollment' notification
    const enrollRes = await request(app)
      .post(`/api/v1/courses/${courseId}/enrollments`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({});
    expect(enrollRes.status).toBe(201);

    // 5. Trainer uploads course library link -> triggers 'content' notification, trainee completes it
    const libRes = await request(app)
      .post('/api/v1/library-items')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        title: 'Course Handbook',
        type: 'link',
        subject: subjectId,
        course: courseId,
        externalUrl: 'https://example.org/handbook',
      });
    expect(libRes.status).toBe(201);

    const completeLib = await request(app)
      .post(`/api/v1/library-items/${libRes.body.data.id}/complete`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(completeLib.status).toBe(200);

    // 6. Trainer creates & publishes questionnaire with a question -> trainee completes attempt
    const qnrRes = await request(app)
      .post('/api/v1/questionnaires')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        title: 'Module Check',
        course: courseId,
        subject: subjectId,
        durationMinutes: 30,
        passMarks: 5,
        opensAt: new Date(Date.now() - 60000).toISOString(),
        deadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        showAnswersAfter: 'submission',
      });
    expect(qnrRes.status).toBe(201);
    const qnrId = qnrRes.body.data.id;

    const qRes = await request(app)
      .post(`/api/v1/questionnaires/${qnrId}/questions`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        text: 'What is 2 + 2?',
        options: [
          { id: 'a', text: '3' },
          { id: 'b', text: '4' },
        ],
        correctOptionIds: ['b'],
        marks: 10,
        order: 1,
      });
    expect(qRes.status).toBe(201);

    const pubQnr = await request(app)
      .patch(`/api/v1/questionnaires/${qnrId}/status`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ status: 'published' });
    expect(pubQnr.status).toBe(200);

    const startAttempt = await request(app)
      .post(`/api/v1/questionnaires/${qnrId}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({});
    expect(startAttempt.status).toBe(201);
    const attemptId = startAttempt.body.data.attempt?.id || startAttempt.body.data.attempt?._id;
    const questionId = startAttempt.body.data.attempt.questions[0]._id;
    expect(questionId).toBeTruthy();

    // Real autosave + submit flow (server grades answers & checks passMarks from Questionnaire)
    const autosaveRes = await request(app)
      .patch(`/api/v1/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ answers: [{ question: questionId, selectedOptionIds: ['b'] }] });
    expect(autosaveRes.status).toBe(200);

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({});
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.attempt.score).toBe(10);
    expect(submitRes.body.data.attempt.percentage).toBe(100);
    expect(submitRes.body.data.attempt.passed).toBe(true);

    // 7. Trainee submits course feedback
    const fbRes = await request(app)
      .post('/api/v1/feedback')
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({
        targetType: 'course',
        targetId: courseId,
        course: courseId,
        rating: 5,
        comment: 'Well structured end-to-end module.',
      });
    expect(fbRes.status).toBe(201);

    // 8. Trainee verifies all 4 notification types & marks all read
    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.map(n => n.type)).toEqual(
      expect.arrayContaining(['account', 'enrollment', 'content', 'assessment'])
    );
    expect(notifRes.body.meta.unreadCount).toBe(4);

    const readAllRes = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(readAllRes.status).toBe(200);

    // 9. Admin inspects analytics overview & exports CSV report
    const analyticsRes = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data).toMatchObject({
      enrollments: 1,
      assessments: { conducted: 1, avgScore: 100 },
    });

    const reportRes = await request(app)
      .get('/api/v1/admin/reports/enrollments/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.text).toContain('Digital Governance Fundamentals');

    // 9b. Course completion -> Certificate issuance -> Public verification -> Admin revocation
    const enrollmentId = enrollRes.body.data.id || enrollRes.body.data._id;
    const completeEnrollment = await request(app)
      .patch(`/api/v1/enrollments/${enrollmentId}/progress`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ progressPercent: 100 });
    expect(completeEnrollment.status).toBe(200);
    expect(completeEnrollment.body.data.status).toBe('completed');

    const issueCertRes = await request(app)
      .post('/api/v1/certificates/issue')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enrollmentId: String(enrollmentId) });
    expect(issueCertRes.status).toBe(201);
    const certId = issueCertRes.body.data.id || issueCertRes.body.data._id;
    const verificationCode = issueCertRes.body.data.verificationCode;

    const verifyCertRes = await request(app).get(`/api/v1/certificates/verify/${verificationCode}`);
    expect(verifyCertRes.status).toBe(200);
    expect(verifyCertRes.body.data.valid).toBe(true);

    const myCertsRes = await request(app)
      .get('/api/v1/certificates/me')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(myCertsRes.status).toBe(200);
    expect(myCertsRes.body.data).toHaveLength(1);

    const certNotifsRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(certNotifsRes.status).toBe(200);
    expect(certNotifsRes.body.data.map(n => n.type)).toContain('certificate');

    const revokeCertRes = await request(app)
      .post(`/api/v1/certificates/${certId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'E2E verification check' });
    expect(revokeCertRes.status).toBe(200);

    const verifyAfterRevoke = await request(app).get(
      `/api/v1/certificates/verify/${verificationCode}`
    );
    expect(verifyAfterRevoke.status).toBe(200);
    expect(verifyAfterRevoke.body.data.valid).toBe(false);

    // 10. Trainee logs out and token is immediately blacklisted
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(afterLogout.status).toBe(401);
  });
});
