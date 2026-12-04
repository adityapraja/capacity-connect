import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { courseFactory, subjectFactory } from './factories.js';

const trainerId = new mongoose.Types.ObjectId('000000000000000000000002');
const trainer2Id = new mongoose.Types.ObjectId('000000000000000000000006');
const adminId = new mongoose.Types.ObjectId('000000000000000000000003');
const traineeId = new mongoose.Types.ObjectId('000000000000000000000001');

const TRAINER_HEADERS = {
  'x-test-user': JSON.stringify({ id: trainerId.toString(), role: 'trainer', status: 'approved' }),
};
const TRAINER2_HEADERS = {
  'x-test-user': JSON.stringify({ id: trainer2Id.toString(), role: 'trainer', status: 'approved' }),
};
const ADMIN_HEADERS = {
  'x-test-user': JSON.stringify({ id: adminId.toString(), role: 'admin', status: 'approved' }),
};
const TRAINEE_HEADERS = {
  'x-test-user': JSON.stringify({ id: traineeId.toString(), role: 'trainee', status: 'approved' }),
};

describe('Questionnaires API', () => {
  let subjectId, courseId;

  beforeAll(async () => {
    const subject = new Subject(subjectFactory({ name: 'Test Subject', code: 'TS101' }));
    await subject.save();
    subjectId = subject._id;

    const course = new Course(
      courseFactory({ subject: subjectId, trainers: [trainerId], status: 'published' })
    );
    await course.save();
    courseId = course._id;
  });

  afterEach(async () => {
    await Question.deleteMany({});
    await Questionnaire.deleteMany({});
  });

  const validPayload = () => ({
    title: 'Test Quiz',
    course: courseId.toString(),
    subject: subjectId.toString(),
    instructions: 'Choose the best answer',
    durationMinutes: 30,
    passMarks: 12,
    opensAt: new Date(Date.now() + 86400000).toISOString(),
    deadline: new Date(Date.now() + 172800000).toISOString(),
    maxAttempts: 1,
    shuffleQuestions: false,
    showAnswersAfter: 'never',
  });

  describe('POST /questionnaires', () => {
    test('trainer creates questionnaire for own course', async () => {
      const res = await request(app)
        .post('/api/v1/questionnaires')
        .set(TRAINER_HEADERS)
        .send(validPayload());
      expect(res.status).toBe(201);
      expect(res.body.data.title).toBe('Test Quiz');
      expect(res.body.data.status).toBe('draft');
    });

    test('trainer cannot create for another trainer course', async () => {
      const res = await request(app)
        .post('/api/v1/questionnaires')
        .set(TRAINER2_HEADERS)
        .send(validPayload());
      expect(res.status).toBe(403);
    });

    test('admin can create for any course', async () => {
      const res = await request(app)
        .post('/api/v1/questionnaires')
        .set(ADMIN_HEADERS)
        .send(validPayload());
      expect(res.status).toBe(201);
    });

    test('trainee cannot create', async () => {
      const res = await request(app)
        .post('/api/v1/questionnaires')
        .set(TRAINEE_HEADERS)
        .send(validPayload());
      expect(res.status).toBe(403);
    });

    test('validates deadline after opensAt', async () => {
      const badPayload = {
        ...validPayload(),
        opensAt: new Date(Date.now() + 172800000).toISOString(),
        deadline: new Date(Date.now() + 86400000).toISOString(),
      };
      const res = await request(app)
        .post('/api/v1/questionnaires')
        .set(TRAINER_HEADERS)
        .send(badPayload);
      expect(res.status).toBe(422);
    });
  });

  describe('GET /questionnaires', () => {
    test('trainer sees own questionnaires', async () => {
      const q1 = new Questionnaire({ ...validPayload(), title: 'Quiz 1', createdBy: trainerId });
      const q2 = new Questionnaire({
        ...validPayload(),
        title: 'Quiz 2',
        createdBy: trainerId,
        status: 'published',
      });
      await q1.save();
      await q2.save();

      const res = await request(app).get('/api/v1/questionnaires').set(TRAINER_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(2);
    });

    test('trainer does not see other trainer questionnaires', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Other Quiz',
        createdBy: trainer2Id,
      });
      await q.save();

      const res = await request(app).get('/api/v1/questionnaires').set(TRAINER_HEADERS);
      expect(res.body.data.length).toBe(0);
    });

    test('admin sees all', async () => {
      const q1 = new Questionnaire({ ...validPayload(), title: 'Quiz 1', createdBy: trainerId });
      const q2 = new Questionnaire({ ...validPayload(), title: 'Quiz 2', createdBy: trainer2Id });
      await q1.save();
      await q2.save();

      const res = await request(app).get('/api/v1/questionnaires').set(ADMIN_HEADERS);
      expect(res.body.data.length).toBe(2);
    });

    test('trainee sees only published', async () => {
      const q1 = new Questionnaire({
        ...validPayload(),
        title: 'Draft Quiz',
        createdBy: trainerId,
        status: 'draft',
      });
      const q2 = new Questionnaire({
        ...validPayload(),
        title: 'Published Quiz',
        createdBy: trainerId,
        status: 'published',
      });
      await q1.save();
      await q2.save();

      const res = await request(app).get('/api/v1/questionnaires').set(TRAINEE_HEADERS);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].title).toBe('Published Quiz');
    });
  });

  describe('GET /questionnaires/:id', () => {
    test('trainer gets own questionnaire without answers', async () => {
      const q = new Questionnaire({ ...validPayload(), title: 'My Quiz', createdBy: trainerId });
      await q.save();

      const res = await request(app).get(`/api/v1/questionnaires/${q._id}`).set(TRAINER_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('My Quiz');
      expect(res.body.data.questions).toBeUndefined();
    });

    test('admin gets questionnaire with answers', async () => {
      const q = new Questionnaire({ ...validPayload(), title: 'Admin Quiz', createdBy: trainerId });
      await q.save();

      const res = await request(app).get(`/api/v1/questionnaires/${q._id}`).set(ADMIN_HEADERS);
      expect(res.body.data.questions).toBeDefined();
    });

    test('trainer cannot access other trainer questionnaire', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Other Quiz',
        createdBy: trainer2Id,
      });
      await q.save();

      const res = await request(app).get(`/api/v1/questionnaires/${q._id}`).set(TRAINER_HEADERS);
      expect(res.status).toBe(403);
    });
  });

  describe('PATCH /questionnaires/:id', () => {
    test('trainer updates own draft questionnaire', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Draft Quiz',
        createdBy: trainerId,
        status: 'draft',
      });
      await q.save();

      const res = await request(app)
        .patch(`/api/v1/questionnaires/${q._id}`)
        .set(TRAINER_HEADERS)
        .send({ title: 'Updated Quiz' });
      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Updated Quiz');
    });

    test('cannot update published questionnaire', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Published Quiz',
        createdBy: trainerId,
        status: 'published',
      });
      await q.save();

      const res = await request(app)
        .patch(`/api/v1/questionnaires/${q._id}`)
        .set(TRAINER_HEADERS)
        .send({ title: 'Hacked' });
      expect(res.status).toBe(400);
    });
  });

  describe('PATCH /questionnaires/:id/status', () => {
    test('trainer publishes draft', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Draft Quiz',
        createdBy: trainerId,
        status: 'draft',
      });
      await q.save();

      const res = await request(app)
        .patch(`/api/v1/questionnaires/${q._id}/status`)
        .set(TRAINER_HEADERS)
        .send({ status: 'published' });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('published');
    });

    test('trainer closes published', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Published Quiz',
        createdBy: trainerId,
        status: 'published',
      });
      await q.save();

      const res = await request(app)
        .patch(`/api/v1/questionnaires/${q._id}/status`)
        .set(TRAINER_HEADERS)
        .send({ status: 'closed' });
      expect(res.body.data.status).toBe('closed');
    });
  });

  describe('POST /questionnaires/:id/duplicate', () => {
    test('trainer duplicates own questionnaire', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Original Quiz',
        createdBy: trainerId,
      });
      await q.save();

      const res = await request(app)
        .post(`/api/v1/questionnaires/${q._id}/duplicate`)
        .set(TRAINER_HEADERS);
      expect(res.status).toBe(201);
      expect(res.body.data.title).toBe('Original Quiz (Copy)');
      expect(res.body.data.status).toBe('draft');
      expect(res.body.data.id).not.toBe(q._id.toString());
    });
  });

  describe('DELETE /questionnaires/:id', () => {
    test('trainer deletes draft with no attempts', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Draft Quiz',
        createdBy: trainerId,
        status: 'draft',
      });
      await q.save();

      const res = await request(app).delete(`/api/v1/questionnaires/${q._id}`).set(TRAINER_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.deleted).toBe(true);
    });

    test('archives if attempts exist', async () => {
      const q = new Questionnaire({
        ...validPayload(),
        title: 'Quiz with Attempts',
        createdBy: trainerId,
        status: 'published',
      });
      await q.save();

      await Attempt.create({
        questionnaire: q._id,
        trainee: traineeId,
        course: courseId,
        attemptNo: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });

      const res = await request(app).delete(`/api/v1/questionnaires/${q._id}`).set(TRAINER_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.archived).toBe(true);
    });
  });
});
