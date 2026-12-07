import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Attempt, attemptService } from '../src/modules/attempts/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';

async function createApprovedUser({ name, email, role }) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status: 'approved' });
}

describe('Phase 5 M2 - Attempt Flow Integration', () => {
  let traineeToken;
  let trainerId;
  let traineeId;
  let subjectId;
  let courseId;
  const createdQnrIds = [];

  beforeAll(async () => {
    const trainer = await createApprovedUser({
      name: 'Attempt Flow Trainer',
      email: `attempt-trainer-${Date.now()}@org.in`,
      role: 'trainer',
    });
    trainerId = trainer._id;

    const trainee = await createApprovedUser({
      name: 'Attempt Flow Trainee',
      email: `attempt-trainee-${Date.now()}@org.in`,
      role: 'trainee',
    });
    traineeId = trainee._id;
    traineeToken = signAccessToken(trainee).token;

    const subject = await Subject.create({
      name: 'Attempt Subject',
      code: `ATS${Date.now().toString().slice(-4)}`,
    });
    subjectId = subject._id;

    const course = await Course.create({
      title: 'Attempt Course',
      slug: `attempt-course-${Date.now()}`,
      description: 'Course for attempt testing',
      subject: subjectId,
      trainers: [trainerId],
      level: 'beginner',
      durationHours: 10,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-01-01'),
      capacity: 30,
      passPercentage: 60,
      status: 'published',
      createdBy: trainerId,
    });
    courseId = course._id;

    await Enrollment.create({ course: courseId, trainee: traineeId, status: 'enrolled' });
  });

  afterAll(async () => {
    await Attempt.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Question.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Questionnaire.deleteMany({ course: courseId });
    await Enrollment.deleteMany({ course: courseId });
    await Course.deleteMany({ _id: courseId });
    await Subject.deleteMany({ _id: subjectId });
    await User.deleteMany({ _id: { $in: [trainerId, traineeId] } });
  });

  test('expiresAt respects both duration and questionnaire deadline', async () => {
    const deadline = new Date(Date.now() + 10 * 60 * 1000);
    const qnr = await Questionnaire.create({
      title: 'Expiry Test',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline,
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    await Question.create({
      questionnaire: qnr._id,
      text: 'Q?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      negativeMarks: 0,
      order: 1,
    });

    const startRes = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(startRes.status).toBe(201);

    const expiresAt = new Date(startRes.body.data.attempt.expiresAt);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(deadline.getTime() + 1000);
  });

  test('autosave validates question ownership across questionnaires', async () => {
    const qnr1 = await Questionnaire.create({
      title: 'Autosave Validation 1',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    const qnr2 = await Questionnaire.create({
      title: 'Autosave Validation 2',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr1._id, qnr2._id);

    await Question.create({
      questionnaire: qnr1._id,
      text: 'Q1?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      order: 1,
    });

    const otherQ = await Question.create({
      questionnaire: qnr2._id,
      text: 'Other Q?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      order: 1,
    });

    const startRes = await request(app)
      .post(`/api/v1/questionnaires/${qnr1._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.attempt._id;

    const autosaveRes = await request(app)
      .patch(`/api/v1/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({
        answers: [{ question: otherQ._id.toString(), selectedOptionIds: ['a'] }],
      });
    expect(autosaveRes.status).toBe(400);
    expect(autosaveRes.body.error.code).toBe('BAD_REQUEST');
  });

  test('concurrent autosave and submit handled without data corruption', async () => {
    const qnr = await Questionnaire.create({
      title: 'Concurrent Test',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    const q = await Question.create({
      questionnaire: qnr._id,
      text: 'Q?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      order: 1,
    });

    const startRes = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    const attemptId = startRes.body.data.attempt._id;

    const autosavePromises = Array(3)
      .fill(null)
      .map((_, i) =>
        request(app)
          .patch(`/api/v1/attempts/${attemptId}/answers`)
          .set('Authorization', `Bearer ${traineeToken}`)
          .send({
            answers: [
              { question: q._id.toString(), selectedOptionIds: i % 2 === 0 ? ['a'] : ['b'] },
            ],
          })
      );
    const submitPromise = request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`);

    const results = await Promise.all([...autosavePromises, submitPromise]);
    const successful = results.filter(r => r.status === 200);
    expect(successful.length).toBeGreaterThanOrEqual(1);

    const finalAttempt = await Attempt.findById(attemptId).lean();
    expect(finalAttempt.status).toBe('submitted');
  });

  test('partial submission grades answered questions and treats unanswered as zero', async () => {
    const qnr = await Questionnaire.create({
      title: 'Partial Submit Test',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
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
        marks: 10,
        order: 2,
      },
    ]);

    const startRes = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    const attemptId = startRes.body.data.attempt._id;

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`);

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.attempt.status).toBe('submitted');
    expect(submitRes.body.data.attempt.score).toBe(0);
    expect(submitRes.body.data.attempt.passed).toBe(false);
  });

  test('auto-submit on expiry processes correctly', async () => {
    const qnr = await Questionnaire.create({
      title: 'Auto-submit Expiry',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    await Question.create({
      questionnaire: qnr._id,
      text: 'Q?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      order: 1,
    });

    const expiredAttempt = await Attempt.create({
      questionnaire: qnr._id,
      trainee: traineeId,
      course: courseId,
      attemptNo: 1,
      expiresAt: new Date(Date.now() - 60000),
      status: 'in_progress',
      answers: [],
    });

    const result = await attemptService.autoSubmitExpired();
    expect(result.processed).toBeGreaterThanOrEqual(1);

    const updated = await Attempt.findById(expiredAttempt._id).lean();
    expect(updated.status).toBe('auto_submitted');
    expect(updated.percentage).toBe(0);
    expect(updated.passed).toBe(false);
  });

  test('negative marking applied correctly', async () => {
    const qnr = await Questionnaire.create({
      title: 'Negative Marks Test',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    const q = await Question.create({
      questionnaire: qnr._id,
      text: 'Negative Mark Q?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      negativeMarks: 2,
      order: 1,
    });

    const startRes = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    const attemptId = startRes.body.data.attempt._id;

    await request(app)
      .patch(`/api/v1/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({ answers: [{ question: q._id.toString(), selectedOptionIds: ['b'] }] });

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`);

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.attempt.score).toBe(-2);
    expect(submitRes.body.data.attempt.percentage).toBe(-20);
  });
});
