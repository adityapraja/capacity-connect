import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Feedback } from '../src/modules/feedback/index.js';
import { analyticsJobs } from '../src/jobs/analytics.jobs.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';

async function createApprovedUser({ name, email, role }) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status: 'approved' });
}

describe('Phase 5 M2 - Counter Reconciliation', () => {
  let adminToken;
  let traineeToken;
  let adminId;
  let trainee1Id;
  let trainee2Id;
  let subjectId;
  let courseId;
  const createdQnrIds = [];

  beforeAll(async () => {
    const admin = await createApprovedUser({
      name: 'Recon Admin',
      email: `recon-admin-${Date.now()}@org.in`,
      role: 'admin',
    });
    adminId = admin._id;
    adminToken = signAccessToken(admin).token;

    const trainee1 = await createApprovedUser({
      name: 'Recon Trainee 1',
      email: `recon-trainee1-${Date.now()}@org.in`,
      role: 'trainee',
    });
    trainee1Id = trainee1._id;
    traineeToken = signAccessToken(trainee1).token;

    const trainee2 = await createApprovedUser({
      name: 'Recon Trainee 2',
      email: `recon-trainee2-${Date.now()}@org.in`,
      role: 'trainee',
    });
    trainee2Id = trainee2._id;

    const subject = await Subject.create({
      name: 'Recon Subject',
      code: `REC${Date.now().toString().slice(-4)}`,
    });
    subjectId = subject._id;

    const course = await Course.create({
      title: 'Recon Course',
      slug: `recon-course-${Date.now()}`,
      description: 'Course for reconciliation testing',
      subject: subjectId,
      trainers: [adminId],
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

    await Course.findByIdAndUpdate(courseId, { enrolledCount: 999 });
  });

  afterAll(async () => {
    await Question.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Questionnaire.deleteMany({ course: courseId });
    await Feedback.deleteMany({ course: courseId });
    await Enrollment.deleteMany({ course: courseId });
    await Course.deleteMany({ _id: courseId });
    await Subject.deleteMany({ _id: subjectId });
    await User.deleteMany({ _id: { $in: [adminId, trainee1Id, trainee2Id] } });
  });

  test('reconcileCounters job fixes enrolledCount drift', async () => {
    await Enrollment.create({ course: courseId, trainee: trainee1Id, status: 'enrolled' });

    const courseBefore = await Course.findById(courseId).lean();
    expect(courseBefore.enrolledCount).toBe(999);

    const result = await analyticsJobs.reconcileCounters({});
    expect(result.coursesFixed).toBeGreaterThanOrEqual(1);

    const courseAfter = await Course.findById(courseId).lean();
    expect(courseAfter.enrolledCount).toBe(1);
  });

  test('reconcileCounters fixes avgRating and ratingCount on courses', async () => {
    await Feedback.insertMany([
      {
        trainee: trainee1Id,
        course: courseId,
        targetType: 'course',
        targetId: courseId,
        rating: 5,
        isAnonymous: false,
      },
      {
        trainee: trainee2Id,
        course: courseId,
        targetType: 'course',
        targetId: courseId,
        rating: 3,
        isAnonymous: false,
      },
    ]);

    await Course.findByIdAndUpdate(courseId, { avgRating: 0, ratingCount: 0 });

    const result = await analyticsJobs.reconcileCounters({});
    expect(result.coursesFixed).toBeGreaterThanOrEqual(1);

    const courseAfter = await Course.findById(courseId).lean();
    expect(courseAfter.avgRating).toBe(4);
    expect(courseAfter.ratingCount).toBe(2);
  });

  test('reconcileCounters fixes questionnaire totals', async () => {
    const qnr = await Questionnaire.create({
      title: 'Recon Questionnaire',
      course: courseId,
      subject: subjectId,
      createdBy: adminId,
      durationMinutes: 30,
      passMarks: 5,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
      totalMarks: 0,
      questionCount: 0,
    });
    createdQnrIds.push(qnr._id);

    await Question.insertMany([
      {
        questionnaire: qnr._id,
        text: 'Q1?',
        options: [
          { id: 'a', text: 'A' },
          { id: 'b', text: 'B' },
        ],
        correctOptionIds: ['a'],
        marks: 10,
        order: 1,
      },
      {
        questionnaire: qnr._id,
        text: 'Q2?',
        options: [
          { id: 'a', text: 'A' },
          { id: 'b', text: 'B' },
        ],
        correctOptionIds: ['b'],
        marks: 5,
        order: 2,
      },
    ]);

    const result = await analyticsJobs.reconcileCounters({});
    expect(result.questionnairesFixed).toBeGreaterThanOrEqual(1);

    const qnrAfter = await Questionnaire.findById(qnr._id).lean();
    expect(qnrAfter.totalMarks).toBe(15);
    expect(qnrAfter.questionCount).toBe(2);
  });

  test('admin can trigger manual reconciliation and non-admin is rejected', async () => {
    const nonAdmin = await request(app)
      .post('/api/v1/admin/counters/reconcile')
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(nonAdmin.status).toBe(403);

    const res = await request(app)
      .post('/api/v1/admin/counters/reconcile')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.coursesFixed).toBeDefined();
    expect(res.body.data.questionnairesFixed).toBeDefined();
  });
});
