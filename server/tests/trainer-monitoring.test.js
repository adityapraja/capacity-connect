import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { userFactory } from './factories.js';

// Helper to create complete test setup
const createTestSetup = async () => {
  const uniqueSuffix = Date.now().toString(36) + Math.random().toString(36).substring(2, 8);

  // Create users
  const trainer = await User.create(
    userFactory({
      name: `Test Trainer ${uniqueSuffix}`,
      email: `trainer-${uniqueSuffix}@test.com`,
      role: 'trainer',
    })
  );
  const trainerId = trainer._id;

  const trainee = await User.create(
    userFactory({
      name: `Test Trainee ${uniqueSuffix}`,
      email: `trainee-${uniqueSuffix}@test.com`,
      role: 'trainee',
    })
  );
  const traineeId = trainee._id;

  const admin = await User.create(
    userFactory({
      name: `Test Admin ${uniqueSuffix}`,
      email: `admin-${uniqueSuffix}@test.com`,
      role: 'admin',
    })
  );
  const adminId = admin._id;

  const trainerHeaders = {
    'x-test-user': JSON.stringify({ id: trainerId.toString(), role: 'trainer' }),
  };
  const adminHeaders = { 'x-test-user': JSON.stringify({ id: adminId.toString(), role: 'admin' }) };
  const traineeHeaders = {
    'x-test-user': JSON.stringify({ id: traineeId.toString(), role: 'trainee' }),
  };

  // Create subject
  const subject = await Subject.create({
    name: `Test Subject ${uniqueSuffix}`,
    code: `TS${uniqueSuffix}`,
  });
  const subjectId = subject._id;

  // Create course with trainer
  const course = await Course.create({
    title: `Test Course ${uniqueSuffix}`,
    slug: `test-course-${uniqueSuffix}`,
    description: 'Test course description',
    subject: subjectId,
    trainers: [trainerId],
    status: 'published',
    createdBy: trainerId,
  });
  const courseId = course._id;

  // Create questionnaire
  const questionnaire = await Questionnaire.create({
    title: 'Test Questionnaire',
    course: courseId,
    subject: subjectId,
    createdBy: trainerId,
    durationMinutes: 30,
    passMarks: 5,
    opensAt: new Date('2027-01-15T04:00:00.000Z'),
    deadline: new Date('2027-01-20T12:00:00.000Z'),
    status: 'published',
  });
  const questionnaireId = questionnaire._id;

  // Create questions
  const questions = await Question.insertMany([
    {
      questionnaire: questionnaireId,
      text: 'Question 1?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 2,
      negativeMarks: 0,
      order: 1,
    },
    {
      questionnaire: questionnaireId,
      text: 'Question 2?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['b'],
      marks: 3,
      negativeMarks: 0,
      order: 2,
    },
  ]);
  const questionIds = questions.map(q => q._id);

  // Enroll trainee
  await Enrollment.create({
    course: courseId,
    trainee: traineeId,
    status: 'enrolled',
  });

  return {
    trainerId,
    traineeId,
    adminId,
    subjectId,
    courseId,
    questionnaireId,
    questionIds,
    trainerHeaders,
    adminHeaders,
    traineeHeaders,
  };
};

// Helper to create test attempts
const createTestAttempts = async (questionnaireId, courseId, traineeId, questionIds) => {
  // Create additional trainees for the other attempts
  const trainee2 = await User.create(
    userFactory({
      name: 'Trainee Two',
      email: 'trainee2@test.com',
      role: 'trainee',
    })
  );
  const trainee3 = await User.create(
    userFactory({
      name: 'Trainee Three',
      email: 'trainee3@test.com',
      role: 'trainee',
    })
  );

  await Attempt.insertMany([
    {
      questionnaire: questionnaireId,
      trainee: traineeId,
      course: courseId,
      attemptNo: 1,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      status: 'submitted',
      percentage: 80,
      score: 4,
      totalMarks: 5,
      passed: true,
      submittedAt: new Date(),
      answers: [
        { question: questionIds[0], selectedOptionIds: ['a'], isCorrect: true, marksAwarded: 2 },
        { question: questionIds[1], selectedOptionIds: ['b'], isCorrect: true, marksAwarded: 3 },
      ],
    },
    {
      questionnaire: questionnaireId,
      trainee: trainee2._id,
      course: courseId,
      attemptNo: 1,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      status: 'submitted',
      percentage: 60,
      score: 3,
      totalMarks: 5,
      passed: true,
      submittedAt: new Date(),
      answers: [
        { question: questionIds[0], selectedOptionIds: ['a'], isCorrect: true, marksAwarded: 2 },
        { question: questionIds[1], selectedOptionIds: ['a'], isCorrect: false, marksAwarded: 0 },
      ],
    },
    {
      questionnaire: questionnaireId,
      trainee: trainee3._id,
      course: courseId,
      attemptNo: 1,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      status: 'auto_submitted',
      percentage: 40,
      score: 2,
      totalMarks: 5,
      passed: false,
      submittedAt: new Date(),
      answers: [
        { question: questionIds[0], selectedOptionIds: ['b'], isCorrect: false, marksAwarded: 0 },
        { question: questionIds[1], selectedOptionIds: ['b'], isCorrect: true, marksAwarded: 3 },
      ],
    },
  ]);
};

describe('Trainer Monitoring API', () => {
  describe('GET /api/v1/trainer/dashboard/summary', () => {
    let setup;

    beforeEach(async () => {
      setup = await createTestSetup();
    });

    test('returns dashboard summary for trainer', async () => {
      const res = await request(app)
        .get('/api/v1/trainer/dashboard/summary')
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        courses: 1,
        trainees: 1,
        pendingQuestionnaires: 0,
        publishedQuestionnaires: 1,
      });
      expect(typeof res.body.data.avgScore).toBe('number');
    });

    test('forbids trainee access', async () => {
      const res = await request(app)
        .get('/api/v1/trainer/dashboard/summary')
        .set(setup.traineeHeaders);

      expect(res.status).toBe(403);
    });

    test('allows admin access', async () => {
      const res = await request(app)
        .get('/api/v1/trainer/dashboard/summary')
        .set(setup.adminHeaders);

      expect(res.status).toBe(200);
    });
  });

  describe('GET /api/v1/trainer/questionnaires/:id/participation', () => {
    let setup;

    beforeEach(async () => {
      setup = await createTestSetup();
    });

    test('returns participation data', async () => {
      const res = await request(app)
        .get(`/api/v1/trainer/questionnaires/${setup.questionnaireId}/participation`)
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].trainee._id).toBe(setup.traineeId.toString());
      // With no attempts created yet, the trainee should be not_started
      expect(res.body.data[0].attemptStatus).toBe('not_started');
      expect(res.body.meta.total).toBe(1);
    });

    test('filters by status', async () => {
      setup = await createTestSetup();
      await createTestAttempts(
        setup.questionnaireId,
        setup.courseId,
        setup.traineeId,
        setup.questionIds
      );

      const res = await request(app)
        .get(
          `/api/v1/trainer/questionnaires/${setup.questionnaireId}/participation?status=submitted`
        )
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      // The enrolled trainee has a submitted attempt
      expect(res.body.data.every(item => item.attemptStatus === 'submitted')).toBe(true);
    });

    test('forbids access to questionnaire not owned by trainer', async () => {
      setup = await createTestSetup();

      // Create another trainer, course, and questionnaire
      const otherTrainer = await User.create(
        userFactory({
          name: 'Other Trainer',
          email: 'other@test.com',
          role: 'trainer',
        })
      );

      const otherCourse = await Course.create({
        title: 'Other Course',
        slug: `other-course-${Date.now()}`,
        description: 'Other course description',
        subject: setup.subjectId,
        trainers: [otherTrainer._id],
        status: 'published',
        createdBy: otherTrainer._id,
      });

      const otherQuestionnaire = await Questionnaire.create({
        title: 'Other Questionnaire',
        course: otherCourse._id,
        subject: setup.subjectId,
        createdBy: otherTrainer._id,
        durationMinutes: 30,
        passMarks: 5,
        opensAt: new Date('2027-01-15T04:00:00.000Z'),
        deadline: new Date('2027-01-20T12:00:00.000Z'),
        status: 'published',
      });

      const res = await request(app)
        .get(`/api/v1/trainer/questionnaires/${otherQuestionnaire._id}/participation`)
        .set(setup.trainerHeaders);

      expect(res.status).toBe(403);

      await User.deleteOne({ _id: otherTrainer._id });
      await Course.deleteOne({ _id: otherCourse._id });
      await Questionnaire.deleteOne({ _id: otherQuestionnaire._id });
    });
  });

  describe('GET /api/v1/trainer/questionnaires/:id/performance', () => {
    let setup;

    beforeEach(async () => {
      setup = await createTestSetup();
      await createTestAttempts(
        setup.questionnaireId,
        setup.courseId,
        setup.traineeId,
        setup.questionIds
      );
    });

    test('returns performance analytics', async () => {
      const res = await request(app)
        .get(`/api/v1/trainer/questionnaires/${setup.questionnaireId}/performance`)
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.attempts).toBe(3);
      expect(res.body.data.passCount).toBe(2);
      expect(res.body.data.failCount).toBe(1);
      expect(typeof res.body.data.avgScore).toBe('number');
      expect(typeof res.body.data.medianScore).toBe('number');
      expect(typeof res.body.data.passRate).toBe('number');
      expect(res.body.data.scoreDistribution).toBeInstanceOf(Array);
      expect(res.body.data.questionDifficulty).toBeInstanceOf(Array);
      expect(res.body.data.questionDifficulty).toHaveLength(2);
    });

    test('question difficulty includes correct percentages', async () => {
      const res = await request(app)
        .get(`/api/v1/trainer/questionnaires/${setup.questionnaireId}/performance`)
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      const qDifficulty = res.body.data.questionDifficulty;
      expect(qDifficulty[0]).toMatchObject({
        questionId: expect.any(String),
        correctPercentage: expect.any(Number),
        attempts: 3,
      });
    });
  });

  describe('GET /api/v1/trainer/questionnaires/:id/trainee-results', () => {
    let setup;

    beforeEach(async () => {
      setup = await createTestSetup();
      await createTestAttempts(
        setup.questionnaireId,
        setup.courseId,
        setup.traineeId,
        setup.questionIds
      );
    });

    test('returns paginated trainee results', async () => {
      const res = await request(app)
        .get(`/api/v1/trainer/questionnaires/${setup.questionnaireId}/trainee-results`)
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.meta.total).toBe(3);
      expect(res.body.data[0]).toMatchObject({
        id: expect.any(String),
        trainee: expect.objectContaining({ name: expect.any(String) }),
        status: expect.any(String),
        score: expect.any(Number),
        passed: expect.any(Boolean),
      });
    });

    test('filters by status', async () => {
      const res = await request(app)
        .get(
          `/api/v1/trainer/questionnaires/${setup.questionnaireId}/trainee-results?status=submitted`
        )
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      expect(res.body.data.every(item => item.status === 'submitted')).toBe(true);
    });
  });

  describe('GET /api/v1/trainer/questionnaires/:id/export', () => {
    let setup;

    beforeEach(async () => {
      setup = await createTestSetup();
      await createTestAttempts(
        setup.questionnaireId,
        setup.courseId,
        setup.traineeId,
        setup.questionIds
      );
    });

    test('returns CSV export', async () => {
      const res = await request(app)
        .get(`/api/v1/trainer/questionnaires/${setup.questionnaireId}/export`)
        .set(setup.trainerHeaders);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-disposition']).toMatch(/attachment/);

      const lines = res.text.trim().split('\n');
      expect(lines.length).toBe(4); // header + 3 data rows
      expect(lines[0]).toContain(
        'Trainee Name,Trainee Email,Status,Score,Percentage,Passed,Submitted At'
      );
      expect(lines[0]).toContain('Q1:');
      expect(lines[0]).toContain('Q2:');
    });
  });

  describe('Authorization', () => {
    let setup;

    beforeEach(async () => {
      setup = await createTestSetup();
    });

    test('forbids trainee from accessing monitoring endpoints', async () => {
      const endpoints = [
        `/api/v1/trainer/questionnaires/${setup.questionnaireId}/participation`,
        `/api/v1/trainer/questionnaires/${setup.questionnaireId}/performance`,
        `/api/v1/trainer/questionnaires/${setup.questionnaireId}/trainee-results`,
        `/api/v1/trainer/questionnaires/${setup.questionnaireId}/export`,
      ];

      for (const endpoint of endpoints) {
        const res = await request(app).get(endpoint).set(setup.traineeHeaders);
        expect(res.status).toBe(403);
      }
    });
  });
});
