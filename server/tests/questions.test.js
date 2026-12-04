import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { Question } from '../src/modules/questions/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { courseFactory, subjectFactory } from './factories.js';

const trainerId = new mongoose.Types.ObjectId('000000000000000000000002');
const trainer2Id = new mongoose.Types.ObjectId('000000000000000000000006');
const traineeId = new mongoose.Types.ObjectId('000000000000000000000001');

const TRAINER_HEADERS = {
  'x-test-user': JSON.stringify({ id: trainerId.toString(), role: 'trainer', status: 'approved' }),
};
const TRAINER2_HEADERS = {
  'x-test-user': JSON.stringify({ id: trainer2Id.toString(), role: 'trainer', status: 'approved' }),
};
const TRAINEE_HEADERS = {
  'x-test-user': JSON.stringify({ id: traineeId.toString(), role: 'trainee', status: 'approved' }),
};

describe('Questions API', () => {
  let subjectId, courseId, questionnaireId;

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

  beforeEach(async () => {
    const q = new Questionnaire({
      title: 'Test Quiz',
      course: courseId,
      subject: subjectId,
      instructions: 'Choose the best answer',
      durationMinutes: 30,
      passMarks: 12,
      opensAt: new Date(Date.now() + 86400000),
      deadline: new Date(Date.now() + 172800000),
      maxAttempts: 1,
      createdBy: trainerId,
      status: 'draft',
    });
    await q.save();
    questionnaireId = q._id;
  });

  afterEach(async () => {
    await Question.deleteMany({});
    await Questionnaire.deleteMany({});
  });

  const validQuestion = {
    text: 'What is 2+2?',
    options: [
      { id: 'a', text: '3' },
      { id: 'b', text: '4' },
      { id: 'c', text: '5' },
    ],
    correctOptionIds: ['b'],
    marks: 1,
    negativeMarks: 0,
    explanation: '2+2=4',
    order: 1,
  };

  describe('POST /questionnaires/:id/questions', () => {
    test('trainer adds question to own draft questionnaire', async () => {
      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER_HEADERS)
        .send(validQuestion);
      expect(res.status).toBe(201);
      expect(res.body.data.text).toBe('What is 2+2?');
      expect(res.body.data.correctOptionIds).toEqual(['b']);
    });

    test('trainer cannot add to other trainer questionnaire', async () => {
      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER2_HEADERS)
        .send(validQuestion);
      expect(res.status).toBe(403);
    });

    test('cannot add to published questionnaire', async () => {
      await Questionnaire.findByIdAndUpdate(questionnaireId, { status: 'published' });
      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER_HEADERS)
        .send(validQuestion);
      expect(res.status).toBe(400);
    });

    test('validates at least 2 options', async () => {
      const bad = { ...validQuestion, options: [{ id: 'a', text: 'Only one' }] };
      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER_HEADERS)
        .send(bad);
      expect(res.status).toBe(422);
    });

    test('validates at least one correct option', async () => {
      const bad = { ...validQuestion, correctOptionIds: [] };
      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER_HEADERS)
        .send(bad);
      expect(res.status).toBe(422);
    });

    test('validates correctOptionIds exist in options', async () => {
      const bad = { ...validQuestion, correctOptionIds: ['z'] };
      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER_HEADERS)
        .send(bad);
      expect(res.status).toBe(422);
    });

    test('sanitizes HTML in text and options', async () => {
      const malicious = {
        ...validQuestion,
        text: '<script>alert(1)</script>What is 2+2?',
        options: [
          { id: 'a', text: '<b>3</b>' },
          { id: 'b', text: '4' },
          { id: 'c', text: '5' },
        ],
      };
      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER_HEADERS)
        .send(malicious);
      expect(res.status).toBe(201);
      expect(res.body.data.text).not.toContain('<script>');
      expect(res.body.data.options[0].text).not.toContain('<b>');
    });
  });

  describe('GET /questionnaires/:id/questions', () => {
    test('trainer gets questions with answers', async () => {
      const q1 = new Question({
        ...validQuestion,
        questionnaire: questionnaireId,
        text: 'Q1',
        order: 1,
      });
      const q2 = new Question({
        ...validQuestion,
        questionnaire: questionnaireId,
        text: 'Q2',
        order: 2,
      });
      await q1.save();
      await q2.save();

      const res = await request(app)
        .get(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINER_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(2);
      expect(res.body.data[0].correctOptionIds).toEqual(['b']);
      expect(res.body.data[0].explanation).toBeDefined();
    });

    test('trainee cannot access questions with answers', async () => {
      const q = new Question({ ...validQuestion, questionnaire: questionnaireId });
      await q.save();

      const res = await request(app)
        .get(`/api/v1/questionnaires/${questionnaireId}/questions`)
        .set(TRAINEE_HEADERS);
      expect(res.status).toBe(403);
    });
  });

  describe('PATCH /questionnaires/:id/questions/:id', () => {
    test('trainer updates own question', async () => {
      const q = new Question({ ...validQuestion, questionnaire: questionnaireId });
      await q.save();

      const res = await request(app)
        .patch(`/api/v1/questionnaires/${questionnaireId}/questions/${q._id}`)
        .set(TRAINER_HEADERS)
        .send({ text: 'Updated question?' });
      expect(res.status).toBe(200);
      expect(res.body.data.text).toBe('Updated question?');
    });

    test('cannot update question in published questionnaire', async () => {
      await Questionnaire.findByIdAndUpdate(questionnaireId, { status: 'published' });
      const q = new Question({ ...validQuestion, questionnaire: questionnaireId });
      await q.save();

      const res = await request(app)
        .patch(`/api/v1/questionnaires/${questionnaireId}/questions/${q._id}`)
        .set(TRAINER_HEADERS)
        .send({ text: 'Hacked' });
      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /questionnaires/:id/questions/:id', () => {
    test('trainer deletes own question', async () => {
      const q = new Question({ ...validQuestion, questionnaire: questionnaireId });
      await q.save();

      const res = await request(app)
        .delete(`/api/v1/questionnaires/${questionnaireId}/questions/${q._id}`)
        .set(TRAINER_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.deleted).toBe(true);
    });

    test('recomputes totals after delete', async () => {
      const q1 = new Question({ ...validQuestion, questionnaire: questionnaireId, order: 1 });
      const q2 = new Question({
        ...validQuestion,
        questionnaire: questionnaireId,
        text: 'Q2',
        order: 2,
      });
      await q1.save();
      await q2.save();

      await Questionnaire.findByIdAndUpdate(questionnaireId, { questionCount: 2, totalMarks: 2 });

      await request(app)
        .delete(`/api/v1/questionnaires/${questionnaireId}/questions/${q1._id}`)
        .set(TRAINER_HEADERS);

      const updated = await Questionnaire.findById(questionnaireId);
      expect(updated.questionCount).toBe(1);
      expect(updated.totalMarks).toBe(1);
    });
  });

  describe('PATCH /questionnaires/:id/questions/reorder', () => {
    test('trainer reorders questions', async () => {
      const q1 = new Question({
        ...validQuestion,
        questionnaire: questionnaireId,
        text: 'Q1',
        order: 1,
      });
      const q2 = new Question({
        ...validQuestion,
        questionnaire: questionnaireId,
        text: 'Q2',
        order: 2,
      });
      await q1.save();
      await q2.save();

      const res = await request(app)
        .patch(`/api/v1/questionnaires/${questionnaireId}/questions/reorder`)
        .set(TRAINER_HEADERS)
        .send({ order: [q2._id.toString(), q1._id.toString()] });
      expect(res.status).toBe(200);

      const updated = await Question.find({ questionnaire: questionnaireId }).sort({ order: 1 });
      expect(updated[0].text).toBe('Q2');
      expect(updated[1].text).toBe('Q1');
    });
  });

  describe('POST /questionnaires/:id/questions/import', () => {
    test('trainer imports questions from CSV', async () => {
      const csv = `text,options,correct,marks,explanation
"What is 2+2?","3|4|5","b",1,"2+2=4"
"What is 3+3?","5|6|7","b",2,"3+3=6"`;

      const res = await request(app)
        .post(`/api/v1/questionnaires/${questionnaireId}/questions/import`)
        .set(TRAINER_HEADERS)
        .send({ csv });
      expect(res.status).toBe(200);
      expect(res.body.data.imported).toBe(2);

      const questions = await Question.find({ questionnaire: questionnaireId });
      expect(questions.length).toBe(2);
    });
  });
});
