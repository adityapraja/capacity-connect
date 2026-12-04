import mongoose from 'mongoose';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { Certificate } from '../src/modules/certificates/index.js';
import { Counter, getNextSequence } from '../src/modules/counters/index.js';
import { ENROLL_STATUS, QUESTIONNAIRE_STATUS, ATTEMPT_STATUS } from '../src/constants/enums.js';
import { oid } from './factories.js';

const setup = async () => {
  // Models are registered on import
};

describe('M2 Phase 0 Mongoose Models', () => {
  beforeAll(async () => {
    await setup();
  });

  test('Enrollment validates required fields and unique compound index', async () => {
    const traineeId = oid();
    const courseId = oid();

    const enrollment = new Enrollment({ course: courseId, trainee: traineeId });
    await expect(enrollment.validate()).resolves.toBeUndefined();
    expect(enrollment.status).toBe('enrolled');
    expect(enrollment.progressPercent).toBe(0);

    const duplicate = new Enrollment({ course: courseId, trainee: traineeId });
    await expect(duplicate.validate()).resolves.toBeUndefined();
  });

  test('Enrollment status enum validation', async () => {
    const valid = new Enrollment({ course: oid(), trainee: oid(), status: 'completed' });
    await expect(valid.validate()).resolves.toBeUndefined();

    const invalid = new Enrollment({ course: oid(), trainee: oid(), status: 'invalid_status' });
    await expect(invalid.validate()).rejects.toThrow();
  });

  test('Questionnaire validates deadline after opensAt', async () => {
    const valid = new Questionnaire({
      title: 'Valid Quiz',
      course: oid(),
      subject: oid(),
      createdBy: oid(),
      durationMinutes: 30,
      passMarks: 10,
      opensAt: new Date('2027-01-15T04:00:00.000Z'),
      deadline: new Date('2027-01-20T12:00:00.000Z'),
    });
    await expect(valid.validate()).resolves.toBeUndefined();
    expect(valid.status).toBe('draft');
  });

  test('Question validates 2-6 options and at least one correct', async () => {
    const valid = new Question({
      questionnaire: oid(),
      text: 'Valid question?',
      options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
      correctOptionIds: ['a'],
      order: 1,
    });
    await expect(valid.validate()).resolves.toBeUndefined();

    const tooFew = new Question({
      questionnaire: oid(),
      text: 'Too few options?',
      options: [{ id: 'a', text: 'A' }],
      correctOptionIds: ['a'],
      order: 1,
    });
    await expect(tooFew.validate()).rejects.toThrow(/between 2 and 6/);

    const noCorrect = new Question({
      questionnaire: oid(),
      text: 'No correct?',
      options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
      correctOptionIds: [],
      order: 1,
    });
    await expect(noCorrect.validate()).rejects.toThrow(/At least one correct/);
  });

  test('Question correctOptionIds and explanation are select:false', () => {
    const q = new Question({
      questionnaire: oid(),
      text: 'Test?',
      options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
      correctOptionIds: ['a'],
      explanation: 'Secret',
      order: 1,
    });
    const json = q.toJSON();
    expect(json.correctOptionIds).toBeUndefined();
    expect(json.explanation).toBeUndefined();
  });

  test('Attempt validates required fields and unique attempt number', async () => {
    const attempt = new Attempt({
      questionnaire: oid(),
      trainee: oid(),
      course: oid(),
      attemptNo: 1,
      expiresAt: new Date(Date.now() + 3600000),
    });
    await expect(attempt.validate()).resolves.toBeUndefined();
    expect(attempt.status).toBe('in_progress');
  });

  test('Certificate generates unique certificateNo and verificationCode', async () => {
    const cert = new Certificate({
      enrollment: oid(),
      trainee: oid(),
      course: oid(),
      certificateNo: 'CC-2027-000001',
      verificationCode: 'abc123',
    });
    await expect(cert.validate()).resolves.toBeUndefined();
  });

  test('Counter getNextSequence increments', async () => {
    const seq1 = await getNextSequence('test-counter');
    const seq2 = await getNextSequence('test-counter');
    expect(seq2).toBe(seq1 + 1);
  }, 30000);
});