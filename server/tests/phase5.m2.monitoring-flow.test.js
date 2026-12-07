import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';

async function createApprovedUser({ name, email, role }) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status: 'approved' });
}

describe('Phase 5 M2 - Trainer Monitoring Integration', () => {
  let trainer1Token;
  let trainer1Id;
  let trainer2Id;
  let trainee1Id;
  let trainee2Id;
  let subjectId;
  let course1Id;
  let course2Id;
  const createdQnrIds = [];

  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    const trainer1 = await createApprovedUser({
      name: 'Monitor Trainer 1',
      email: `monitor-trainer1-${suffix}@org.in`,
      role: 'trainer',
    });
    trainer1Id = trainer1._id;
    trainer1Token = signAccessToken(trainer1).token;

    const trainer2 = await createApprovedUser({
      name: 'Monitor Trainer 2',
      email: `monitor-trainer2-${suffix}@org.in`,
      role: 'trainer',
    });
    trainer2Id = trainer2._id;

    const trainee1 = await createApprovedUser({
      name: 'Monitor Trainee 1',
      email: `monitor-trainee1-${suffix}@org.in`,
      role: 'trainee',
    });
    trainee1Id = trainee1._id;

    const trainee2 = await createApprovedUser({
      name: 'Monitor Trainee 2',
      email: `monitor-trainee2-${suffix}@org.in`,
      role: 'trainee',
    });
    trainee2Id = trainee2._id;

    const subject = await Subject.create({
      name: 'Monitor Subject',
      code: `MON${Date.now().toString().slice(-4)}`,
    });
    subjectId = subject._id;

    const course1 = await Course.create({
      title: 'Monitor Course 1',
      slug: `monitor-course-1-${suffix}`,
      description: 'Course 1 for monitoring',
      subject: subjectId,
      trainers: [trainer1Id],
      level: 'beginner',
      durationHours: 10,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-01-01'),
      capacity: 30,
      passPercentage: 60,
      status: 'published',
      createdBy: trainer1Id,
    });
    course1Id = course1._id;

    const course2 = await Course.create({
      title: 'Monitor Course 2',
      slug: `monitor-course-2-${suffix}`,
      description: 'Course 2 for monitoring',
      subject: subjectId,
      trainers: [trainer2Id],
      level: 'beginner',
      durationHours: 10,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-01-01'),
      capacity: 30,
      passPercentage: 60,
      status: 'published',
      createdBy: trainer2Id,
    });
    course2Id = course2._id;

    await Enrollment.create({ course: course1Id, trainee: trainee1Id, status: 'enrolled' });
    await Enrollment.create({ course: course1Id, trainee: trainee2Id, status: 'enrolled' });
  });

  afterEach(async () => {
    await Attempt.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Question.deleteMany({ questionnaire: { $in: createdQnrIds } });
    await Questionnaire.deleteMany({ course: { $in: [course1Id, course2Id] } });
    await Enrollment.deleteMany({ course: { $in: [course1Id, course2Id] } });
    await Course.deleteMany({ _id: { $in: [course1Id, course2Id] } });
    await Subject.deleteMany({ _id: subjectId });
    createdQnrIds.length = 0;
  });

  test('trainer dashboard summary shows correct counts', async () => {
    const qnr = await Questionnaire.create({
      title: 'Trainer 1 Questionnaire',
      course: course1Id,
      subject: subjectId,
      createdBy: trainer1Id,
      durationMinutes: 30,
      passMarks: 5,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    const question = await Question.create({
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

    await Attempt.insertMany([
      {
        questionnaire: qnr._id,
        trainee: trainee1Id,
        course: course1Id,
        attemptNo: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        status: 'submitted',
        percentage: 80,
        score: 8,
        totalMarks: 10,
        passed: true,
        submittedAt: new Date(),
        answers: [
          { question: question._id, selectedOptionIds: ['a'], isCorrect: true, marksAwarded: 10 },
        ],
      },
      {
        questionnaire: qnr._id,
        trainee: trainee2Id,
        course: course1Id,
        attemptNo: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        status: 'submitted',
        percentage: 60,
        score: 6,
        totalMarks: 10,
        passed: true,
        submittedAt: new Date(),
        answers: [
          { question: question._id, selectedOptionIds: ['b'], isCorrect: false, marksAwarded: 0 },
        ],
      },
    ]);

    const res = await request(app)
      .get('/api/v1/trainer/dashboard/summary')
      .set('Authorization', `Bearer ${trainer1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.courses).toBe(1);
    expect(res.body.data.trainees).toBe(2);
    expect(res.body.data.publishedQuestionnaires).toBe(1);
    expect(res.body.data.avgScore).toBe(70);
  });

  test("trainer cannot access other trainer's questionnaire monitoring", async () => {
    const qnr = await Questionnaire.create({
      title: 'Trainer 2 Questionnaire',
      course: course2Id,
      subject: subjectId,
      createdBy: trainer2Id,
      durationMinutes: 30,
      passMarks: 5,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    const res = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnr._id}/participation`)
      .set('Authorization', `Bearer ${trainer1Token}`);

    expect(res.status).toBe(403);
  });

  test('trainer can view participation for own questionnaire', async () => {
    const qnr = await Questionnaire.create({
      title: 'Participation Test',
      course: course1Id,
      subject: subjectId,
      createdBy: trainer1Id,
      durationMinutes: 30,
      passMarks: 5,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    await Attempt.create({
      questionnaire: qnr._id,
      trainee: trainee1Id,
      course: course1Id,
      attemptNo: 1,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      status: 'submitted',
      percentage: 80,
      submittedAt: new Date(),
    });

    const res = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnr._id}/participation`)
      .set('Authorization', `Bearer ${trainer1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    const t1 = res.body.data.find(
      i => (i.trainee.id || i.trainee._id)?.toString() === trainee1Id.toString()
    );
    expect(t1.attemptStatus).toBe('submitted');
    const t2 = res.body.data.find(
      i => (i.trainee.id || i.trainee._id)?.toString() === trainee2Id.toString()
    );
    expect(t2.attemptStatus).toBe('not_started');
  });

  test('trainer can view performance analytics', async () => {
    const qnr = await Questionnaire.create({
      title: 'Performance Test',
      course: course1Id,
      subject: subjectId,
      createdBy: trainer1Id,
      durationMinutes: 30,
      passMarks: 5,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    const question = await Question.create({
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

    await Attempt.insertMany([
      {
        questionnaire: qnr._id,
        trainee: trainee1Id,
        course: course1Id,
        attemptNo: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        status: 'submitted',
        percentage: 80,
        score: 8,
        totalMarks: 10,
        passed: true,
        submittedAt: new Date(),
        answers: [
          { question: question._id, selectedOptionIds: ['a'], isCorrect: true, marksAwarded: 10 },
        ],
      },
      {
        questionnaire: qnr._id,
        trainee: trainee2Id,
        course: course1Id,
        attemptNo: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        status: 'submitted',
        percentage: 60,
        score: 6,
        totalMarks: 10,
        passed: true,
        submittedAt: new Date(),
        answers: [
          { question: question._id, selectedOptionIds: ['b'], isCorrect: false, marksAwarded: 0 },
        ],
      },
    ]);

    const res = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnr._id}/performance`)
      .set('Authorization', `Bearer ${trainer1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.attempts).toBe(2);
    expect(res.body.data.avgScore).toBe(70);
    expect(res.body.data.passRate).toBe(100);
    expect(res.body.data.questionDifficulty).toHaveLength(1);
  });

  test('trainer can export results as CSV', async () => {
    const qnr = await Questionnaire.create({
      title: 'Export Test',
      course: course1Id,
      subject: subjectId,
      createdBy: trainer1Id,
      durationMinutes: 30,
      passMarks: 5,
      opensAt: new Date(Date.now() - 60000),
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'published',
    });
    createdQnrIds.push(qnr._id);

    const question = await Question.create({
      questionnaire: qnr._id,
      text: 'Export Q?',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      correctOptionIds: ['a'],
      marks: 10,
      order: 1,
    });

    await Attempt.create({
      questionnaire: qnr._id,
      trainee: trainee1Id,
      course: course1Id,
      attemptNo: 1,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      status: 'submitted',
      percentage: 80,
      submittedAt: new Date(),
      answers: [
        { question: question._id, selectedOptionIds: ['a'], isCorrect: true, marksAwarded: 10 },
      ],
    });

    const res = await request(app)
      .get(`/api/v1/trainer/questionnaires/${qnr._id}/export`)
      .set('Authorization', `Bearer ${trainer1Token}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    const lines = res.text.trim().split('\n');
    expect(lines.length).toBe(2);
    expect(lines[0]).toContain('Trainee Name');
    expect(lines[0]).toContain('Q1:');
  });

  test('trainer can filter trainee results by status and paginate', async () => {
    const qnr = await Questionnaire.create({
      title: 'Filter Test',
      course: course1Id,
      subject: subjectId,
      createdBy: trainer1Id,
      durationMinutes: 30,
      passMarks: 5,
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

    await Attempt.insertMany([
      {
        questionnaire: qnr._id,
        trainee: trainee1Id,
        course: course1Id,
        attemptNo: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        status: 'submitted',
        percentage: 80,
        submittedAt: new Date(),
      },
      {
        questionnaire: qnr._id,
        trainee: trainee2Id,
        course: course1Id,
        attemptNo: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        status: 'in_progress',
      },
    ]);

    const res = await request(app)
      .get(
        `/api/v1/trainer/questionnaires/${qnr._id}/trainee-results?status=submitted&page=1&limit=10`
      )
      .set('Authorization', `Bearer ${trainer1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].status).toBe('submitted');
    expect(res.body.meta.total).toBe(1);
  });
});
