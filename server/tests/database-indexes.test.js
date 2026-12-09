import mongoose from 'mongoose';
import { Attempt } from '../src/modules/attempts/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Certificate } from '../src/modules/certificates/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { ensurePhase5Indexes } from '../src/scripts/add-phase5-indexes.js';

function collectPlanStages(stage, stages = []) {
  if (!stage || typeof stage !== 'object') return stages;
  if (stage.stage) stages.push(stage.stage);
  if (stage.inputStage) collectPlanStages(stage.inputStage, stages);
  if (Array.isArray(stage.inputStages)) {
    stage.inputStages.forEach(s => collectPlanStages(s, stages));
  }
  if (stage.winningPlan) collectPlanStages(stage.winningPlan, stages);
  if (stage.queryPlanner) collectPlanStages(stage.queryPlanner, stages);
  return stages;
}

describe('Database Index Verification', () => {
  const oid = () => new mongoose.Types.ObjectId();

  beforeAll(async () => {
    await ensurePhase5Indexes();
  });

  test('migration script registers all expected compound indexes', async () => {
    const [attemptIndexes, questionIndexes, enrollmentIndexes, certIndexes] = await Promise.all([
      Attempt.collection.indexes(),
      Question.collection.indexes(),
      Enrollment.collection.indexes(),
      Certificate.collection.indexes(),
    ]);

    expect(attemptIndexes.some(i => i.name === 'questionnaire_1_status_1_submittedAt_-1')).toBe(
      true
    );
    expect(questionIndexes.some(i => i.name === 'questionnaire_1__id_1')).toBe(true);
    expect(enrollmentIndexes.some(i => i.name === 'course_1_status_1_enrolledAt_-1')).toBe(true);
    expect(certIndexes.some(i => i.key && i.key.verificationCode === 1 && i.unique)).toBe(true);
    expect(certIndexes.some(i => i.key && i.key.trainee === 1 && i.key.issuedAt === -1)).toBe(true);
  });

  test('common M2 queries use index scans (IXSCAN) without COLLSCAN', async () => {
    const qnrId = oid();
    const courseId = oid();
    const traineeId = oid();
    const questionId = oid();

    const plans = await Promise.all([
      Attempt.find({ questionnaire: qnrId, status: 'submitted' })
        .sort({ submittedAt: -1 })
        .explain('executionStats'),
      Attempt.find({ trainee: traineeId }).sort({ submittedAt: -1 }).explain('executionStats'),
      Question.find({ questionnaire: qnrId, _id: questionId }).explain('executionStats'),
      Question.find({ questionnaire: qnrId }).sort({ order: 1 }).explain('executionStats'),
      Enrollment.find({ course: courseId, status: 'enrolled' })
        .sort({ enrolledAt: -1 })
        .explain('executionStats'),
      Certificate.find({ verificationCode: 'ABC123DEF456' }).explain('executionStats'),
      Certificate.find({ trainee: traineeId }).sort({ issuedAt: -1 }).explain('executionStats'),
    ]);

    for (const plan of plans) {
      const stages = collectPlanStages(plan);
      expect(stages).not.toContain('COLLSCAN');
      expect(stages.some(s => s === 'IXSCAN' || s === 'EXPRESS_IXSCAN' || s === 'IDHACK')).toBe(
        true
      );
    }
  });
});
