import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { attemptService } from '../src/modules/attempts/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';

async function createApprovedUser({ name, email, role }) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status: 'approved' });
}

describe('Phase 5 M2 - Questionnaire Flow Integration', () => {
  let trainerToken;
  let traineeToken;
  let adminId;
  let trainerId;
  let traineeId;
  let subjectId;
  let courseId;
  const createdQnrIds = [];

  beforeAll(async () => {
    const admin = await createApprovedUser({
      name: 'QFlow Admin',
      email: `qflow-admin-${Date.now()}@org.in`,
      role: 'admin',
    });
    adminId = admin._id;

    const trainer = await createApprovedUser({
      name: 'QFlow Trainer',
      email: `qflow-trainer-${Date.now()}@org.in`,
      role: 'trainer',
    });
    trainerId = trainer._id;
    trainerToken = signAccessToken(trainer).token;

    const trainee = await createApprovedUser({
      name: 'QFlow Trainee',
      email: `qflow-trainee-${Date.now()}@org.in`,
      role: 'trainee',
    });
    traineeId = trainee._id;
    traineeToken = signAccessToken(trainee).token;

    const subject = await Subject.create({
      name: 'QFlow Subject',
      code: `QFS${Date.now().toString().slice(-4)}`,
      description: 'Test subject',
    });
    subjectId = subject._id;

    const course = await Course.create({
      title: 'QFlow Course',
      slug: `qflow-course-${Date.now()}`,
      description: 'Course for questionnaire flow testing',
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

    await Enrollment.create({ course: courseId, trainee: traineeId, status: 'enrolled' });
  });

  afterAll(async () => {
    await Attempt.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Question.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Questionnaire.deleteMany({ course: courseId });
    await Enrollment.deleteMany({ course: courseId });
    await Course.deleteMany({ _id: courseId });
    await Subject.deleteMany({ _id: subjectId });
    await User.deleteMany({ _id: { $in: [adminId, traineeId, trainerId] } });
  });

  test('trainer creates questionnaire with questions, publishes, trainee attempts, trainer monitors & exports CSV', async () => {
    const qnrRes = await request(app)
      .post('/api/v1/questionnaires')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        title: 'Full Flow Questionnaire',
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
    createdQnrIds.push(qnrId);

    const q1Res = await request(app)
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
        negativeMarks: 2,
        order: 1,
      });
    expect(q1Res.status).toBe(201);

    const q2Res = await request(app)
      .post(`/api/v1/questionnaires/${qnrId}/questions`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        text: 'What is 3 * 3?',
        options: [
          { id: 'a', text: '6' },
          { id: 'b', text: '9' },
        ],
        correctOptionIds: ['b'],
        marks: 10,
        negativeMarks: 2,
        order: 2,
      });
    expect(q2Res.status).toBe(201);

    const pubRes = await request(app)
      .patch(`/api/v1/questionnaires/${qnrId}/status`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ status: 'published' });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.status).toBe('published');

    // Trainee starts attempt, autosaves (1 correct, 1 wrong -> 10 - 2 = 8/20 = 40%), submits
    const startRes = await request(app)
      .post(`/api/v1/questionnaires/${qnrId}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.attempt._id;
    const questions = startRes.body.data.attempt.questions;
    expect(questions).toHaveLength(2);

    const autosaveRes = await request(app)
      .patch(`/api/v1/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({
        answers: [
          { question: questions[0]._id, selectedOptionIds: ['b'] },
          { question: questions[1]._id, selectedOptionIds: ['a'] },
        ],
      });
    expect(autosaveRes.status).toBe(200);

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.attempt.status).toBe('submitted');
    expect(submitRes.body.data.attempt.score).toBe(8);
    expect(submitRes.body.data.attempt.percentage).toBe(40);
    expect(submitRes.body.data.attempt.passed).toBe(true);

    // Trainer views participation, performance, trainee results, and CSV export
    const partRes = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnrId}/participation`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(partRes.status).toBe(200);
    expect(partRes.body.data).toHaveLength(1);
    expect(partRes.body.data[0].attemptStatus).toBe('submitted');

    const perfRes = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnrId}/performance`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(perfRes.status).toBe(200);
    expect(perfRes.body.data.avgScore).toBe(40);

    const resultsRes = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnrId}/trainee-results`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(resultsRes.status).toBe(200);
    expect(resultsRes.body.data).toHaveLength(1);

    const exportRes = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnrId}/export`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toMatch(/text\/csv/);
    expect(exportRes.text).toContain('Trainee Name');
    expect(exportRes.text).toContain('Q1:');
  });

  test('auto-submit on expiry works', async () => {
    const qnr = await Questionnaire.create({
      title: 'Auto-submit Test',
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
      text: 'Quick question?',
      options: [
        { id: 'a', text: 'Yes' },
        { id: 'b', text: 'No' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      negativeMarks: 0,
      order: 1,
    });

    const attempt = await Attempt.create({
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

    const updated = await Attempt.findById(attempt._id).lean();
    expect(updated.status).toBe('auto_submitted');
    expect(updated.percentage).toBe(0);
  });

  test('maxAttempts enforced', async () => {
    const qnr = await Questionnaire.create({
      title: 'Max Attempts Test',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
      maxAttempts: 2,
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

    const a1 = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(a1.status).toBe(201);
    expect(a1.body.data.attempt.attemptNo).toBe(1);
    await request(app)
      .post(`/api/v1/attempts/${a1.body.data.attempt._id}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`);

    const a2 = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(a2.status).toBe(201);
    expect(a2.body.data.attempt.attemptNo).toBe(2);
    await request(app)
      .post(`/api/v1/attempts/${a2.body.data.attempt._id}/submit`)
      .set('Authorization', `Bearer ${traineeToken}`);

    const a3 = await request(app)
      .post(`/api/v1/questionnaires/${qnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(a3.status).toBe(400);
    expect(a3.body.error.code).toBe('ATTEMPT_LIMIT_REACHED');
  });

  test('deadline enforcement: cannot start after deadline or before opensAt', async () => {
    const pastQnr = await Questionnaire.create({
      title: 'Past Deadline',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date('2026-01-01'),
      deadline: new Date('2026-01-02'),
      status: 'published',
    });
    createdQnrIds.push(pastQnr._id);

    const pastRes = await request(app)
      .post(`/api/v1/questionnaires/${pastQnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe('DEADLINE_PASSED');

    const futureQnr = await Questionnaire.create({
      title: 'Future Opens',
      course: courseId,
      subject: subjectId,
      createdBy: trainerId,
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      deadline: new Date(Date.now() + 48 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(futureQnr._id);

    const futureRes = await request(app)
      .post(`/api/v1/questionnaires/${futureQnr._id}/attempts`)
      .set('Authorization', `Bearer ${traineeToken}`);
    expect(futureRes.status).toBe(400);
    expect(futureRes.body.error.code).toBe('ASSESSMENT_NOT_OPEN');
  });
});
