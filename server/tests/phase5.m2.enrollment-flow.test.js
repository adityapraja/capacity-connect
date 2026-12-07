import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Notification } from '../src/modules/notifications/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';

async function createApprovedUser({ name, email, role }) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status: 'approved' });
}

describe('Phase 5 M2 - Enrollment Flow Integration', () => {
  let adminToken;
  let traineeToken;
  let trainerToken;
  let adminId;
  let traineeId;
  let trainerId;
  let subjectId;
  let courseId;
  const extraSubjectIds = [];

  beforeAll(async () => {
    const admin = await createApprovedUser({
      name: 'Enrollment Admin',
      email: `enroll-admin-${Date.now()}@org.in`,
      role: 'admin',
    });
    adminId = admin._id;
    adminToken = signAccessToken(admin).token;

    const trainer = await createApprovedUser({
      name: 'Enrollment Trainer',
      email: `enroll-trainer-${Date.now()}@org.in`,
      role: 'trainer',
    });
    trainerId = trainer._id;
    trainerToken = signAccessToken(trainer).token;

    const trainee = await createApprovedUser({
      name: 'Enrollment Trainee',
      email: `enroll-trainee-${Date.now()}@org.in`,
      role: 'trainee',
    });
    traineeId = trainee._id;
    traineeToken = signAccessToken(trainee).token;

    const subject = await Subject.create({
      name: 'Enrollment Subject',
      code: `ENS${Date.now().toString().slice(-4)}`,
      description: 'Test subject',
    });
    subjectId = subject._id;

    const course = await Course.create({
      title: 'Enrollment Test Course',
      slug: `enrollment-test-course-${Date.now()}`,
      description: 'Course for enrollment flow testing',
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
  });

  afterAll(async () => {
    await User.deleteMany({ _id: { $in: [adminId, traineeId, trainerId] } });
    await Subject.deleteMany({ _id: { $in: [subjectId, ...extraSubjectIds] } });
    await Course.deleteMany({ _id: courseId });
    await Enrollment.deleteMany({ course: courseId });
    await Notification.deleteMany({ recipient: traineeId });
  });

  test('trainee enrolls in published course, increments enrolledCount and sends notification', async () => {
    const courseBefore = await Course.findById(courseId).lean();
    const initialCount = courseBefore.enrolledCount || 0;

    const res = await request(app)
      .post(`/api/v1/courses/${courseId}/enrollments`)
      .set('Authorization', `Bearer ${traineeToken}`);

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('enrolled');

    const courseAfter = await Course.findById(courseId).lean();
    expect(courseAfter.enrolledCount).toBe(initialCount + 1);

    const notif = await Notification.findOne({ user: traineeId, type: 'enrollment' }).lean();
    expect(notif).toBeTruthy();
  });

  test('prevents duplicate enrollment', async () => {
    const res = await request(app)
      .post(`/api/v1/courses/${courseId}/enrollments`)
      .set('Authorization', `Bearer ${traineeToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_ENROLLED');
  });

  test('respects capacity limit', async () => {
    const capSubject = await Subject.create({
      name: 'Cap Subject',
      code: `CAP${Date.now().toString().slice(-4)}`,
    });
    extraSubjectIds.push(capSubject._id);

    const limitedCourse = await Course.create({
      title: 'Limited Capacity Course',
      slug: `limited-capacity-course-${Date.now()}`,
      description: 'Course with capacity 1',
      subject: capSubject._id,
      trainers: [trainerId],
      status: 'published',
      capacity: 1,
      passPercentage: 60,
      createdBy: adminId,
    });

    const res1 = await request(app)
      .post(`/api/v1/courses/${limitedCourse._id}/enrollments`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(res1.status).toBe(201);

    const anotherTrainee = await createApprovedUser({
      name: 'Another Trainee',
      email: `another-${Date.now()}@org.in`,
      role: 'trainee',
    });
    const anotherToken = signAccessToken(anotherTrainee).token;

    const res2 = await request(app)
      .post(`/api/v1/courses/${limitedCourse._id}/enrollments`)
      .set('Authorization', `Bearer ${anotherToken}`);
    expect(res2.status).toBe(400);
    expect(res2.body.error.code).toBe('COURSE_FULL');

    await Enrollment.deleteMany({ course: limitedCourse._id });
    await User.deleteOne({ _id: anotherTrainee._id });
    await Course.deleteOne({ _id: limitedCourse._id });
  });

  test('rejects enrollment in draft course', async () => {
    const draftCourse = await Course.create({
      title: 'Draft Course',
      slug: `draft-course-${Date.now()}`,
      description: 'Draft course',
      subject: subjectId,
      trainers: [trainerId],
      status: 'draft',
      passPercentage: 60,
      createdBy: adminId,
    });

    const res = await request(app)
      .post(`/api/v1/courses/${draftCourse._id}/enrollments`)
      .set('Authorization', `Bearer ${traineeToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/not published/);

    await Course.deleteOne({ _id: draftCourse._id });
  });

  test('trainee can drop enrollment before completion, count decrements', async () => {
    const courseBefore = await Course.findById(courseId).lean();
    const countBefore = courseBefore.enrolledCount;

    const res = await request(app)
      .delete(`/api/v1/courses/${courseId}/enrollments/me`)
      .set('Authorization', `Bearer ${traineeToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('dropped');

    const courseAfter = await Course.findById(courseId).lean();
    expect(courseAfter.enrolledCount).toBe(countBefore - 1);
  });

  test('progress tracking completes enrollment and blocks dropping completed enrollment', async () => {
    const progressTrainee = await createApprovedUser({
      name: 'Progress Trainee',
      email: `progress-${Date.now()}@org.in`,
      role: 'trainee',
    });
    const progressToken = signAccessToken(progressTrainee).token;

    const enrollRes = await request(app)
      .post(`/api/v1/courses/${courseId}/enrollments`)
      .set('Authorization', `Bearer ${progressToken}`);
    expect(enrollRes.status).toBe(201);
    const enrollmentId = enrollRes.body.data.id || enrollRes.body.data._id;

    const progRes = await request(app)
      .patch(`/api/v1/enrollments/${enrollmentId}/progress`)
      .set('Authorization', `Bearer ${progressToken}`)
      .send({ progressPercent: 100 });
    expect(progRes.status).toBe(200);
    expect(progRes.body.data.status).toBe('completed');
    expect(progRes.body.data.progressPercent).toBe(100);

    const dropCompleted = await request(app)
      .delete(`/api/v1/courses/${courseId}/enrollments/me`)
      .set('Authorization', `Bearer ${progressToken}`);
    expect(dropCompleted.status).toBe(400);

    await Enrollment.deleteOne({ _id: enrollmentId });
    await User.deleteOne({ _id: progressTrainee._id });
  });

  test('trainer can view course participants', async () => {
    const partTrainee = await createApprovedUser({
      name: 'Participant Trainee',
      email: `participant-${Date.now()}@org.in`,
      role: 'trainee',
    });
    const partToken = signAccessToken(partTrainee).token;
    await request(app)
      .post(`/api/v1/courses/${courseId}/enrollments`)
      .set('Authorization', `Bearer ${partToken}`);

    const res = await request(app)
      .get(`/api/v1/courses/${courseId}/participants`)
      .set('Authorization', `Bearer ${trainerToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    await Enrollment.deleteMany({ course: courseId, trainee: partTrainee._id });
    await User.deleteOne({ _id: partTrainee._id });
  });

  test('admin can view all enrollments', async () => {
    const res = await request(app)
      .get('/api/v1/enrollments')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });
});
