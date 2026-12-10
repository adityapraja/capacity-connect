import mongoose from 'mongoose';
import { Attempt } from './index.js';
import { Questionnaire } from '../questionnaires/index.js';
import { Question } from '../questions/index.js';
import { enrollmentService } from '../enrollments/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { withTransactionOrFallback } from '../../utils/withTransaction.js';

export const attemptService = {
  async startAttempt(traineeId, questionnaireId, session = null) {
    const questionnaire = await Questionnaire.findById(questionnaireId).session(session);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (questionnaire.status !== 'published') {
      throw ApiError.badRequest('Questionnaire is not published');
    }

    const now = new Date();
    if (now < questionnaire.opensAt) {
      throw ApiError.badRequestWithCode('ASSESSMENT_NOT_OPEN', 'Questionnaire has not opened yet');
    }
    if (now > questionnaire.deadline) {
      throw ApiError.badRequestWithCode('DEADLINE_PASSED', 'Questionnaire deadline has passed');
    }

    const isEnrolled = await enrollmentService.isEnrolled(traineeId, questionnaire.course);
    if (!isEnrolled) {
      throw ApiError.forbidden(
        'NOT_ENROLLED',
        'You must be enrolled in the course to attempt this questionnaire'
      );
    }

    const attemptCount = await Attempt.countDocuments({
      questionnaire: questionnaireId,
      trainee: traineeId,
      status: { $in: ['in_progress', 'submitted', 'auto_submitted'] },
    }).session(session);

    if (attemptCount >= questionnaire.maxAttempts) {
      throw ApiError.badRequestWithCode('ATTEMPT_LIMIT_REACHED', 'Maximum attempts reached');
    }

    const questions = await Question.find({ questionnaire: questionnaireId })
      .sort({ order: 1 })
      .session(session)
      .lean();

    if (questions.length === 0) {
      throw ApiError.badRequest('Questionnaire has no questions');
    }

    const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0);
    const passMarks = questionnaire.passMarks;

    const startedAt = new Date();
    const durationMs = questionnaire.durationMinutes * 60 * 1000;
    const expiresAt = new Date(
      Math.min(startedAt.getTime() + durationMs, questionnaire.deadline.getTime())
    );

    const attempt = new Attempt({
      questionnaire: questionnaireId,
      trainee: traineeId,
      course: questionnaire.course,
      attemptNo:
        (await Attempt.countDocuments({
          questionnaire: questionnaireId,
          trainee: traineeId,
        }).session(session)) + 1,
      startedAt,
      expiresAt,
      questionOrder: questions.map(q => q._id),
      answers: [],
      totalMarks,
      passMarks,
      status: 'in_progress',
    });

    await attempt.save({ session });

    // Return questions without correct answers for the trainee
    const questionsForTrainee = questions.map(q => ({
      _id: q._id,
      text: q.text,
      options: q.options,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      order: q.order,
    }));

    return {
      attempt: {
        ...attempt.toObject(),
        questions: questionsForTrainee,
      },
      expiresAt,
    };
  },

  async autosaveAnswers(attemptId, traineeId, answers) {
    const attempt = await Attempt.findOne({ _id: attemptId, trainee: traineeId });
    if (!attempt) throw ApiError.notFound('Attempt not found');

    if (attempt.status !== 'in_progress') {
      throw ApiError.badRequest('Cannot autosave: attempt is not in progress');
    }

    if (new Date() > attempt.expiresAt) {
      throw ApiError.badRequestWithCode('TIME_LIMIT_EXCEEDED', 'Attempt time has expired');
    }

    // Validate all referenced questions belong to this questionnaire
    const questionIds = answers.map(a => a.question);
    const questions = await Question.find({
      _id: { $in: questionIds },
      questionnaire: attempt.questionnaire,
    })
      .select('+correctOptionIds')
      .lean();
    const questionMap = new Map(questions.map(q => [q._id.toString(), q]));

    const processedAnswers = answers.map(ans => {
      const question = questionMap.get(ans.question);
      if (!question) {
        throw ApiError.badRequest(`Question ${ans.question} not found in this questionnaire`);
      }

      const selectedOptionIds = ans.selectedOptionIds || [];
      const isCorrect =
        question.correctOptionIds.length === selectedOptionIds.length &&
        selectedOptionIds.every(id => question.correctOptionIds.includes(id));

      const marksAwarded = isCorrect ? question.marks || 1 : -(question.negativeMarks || 0);

      return {
        question: ans.question,
        selectedOptionIds,
        isCorrect,
        marksAwarded,
      };
    });

    const updated = await Attempt.findOneAndUpdate(
      { _id: attemptId, trainee: traineeId, status: 'in_progress' },
      { $set: { answers: processedAnswers } },
      { returnDocument: 'after' }
    );
    if (!updated) {
      throw ApiError.badRequest('Cannot autosave: attempt is not in progress');
    }

    return { answers: processedAnswers };
  },

  async submitAttempt(attemptId, traineeId) {
    return withTransactionOrFallback(async session => {
      const attempt = await Attempt.findOne({ _id: attemptId, trainee: traineeId }).session(
        session
      );
      if (!attempt) throw ApiError.notFound('Attempt not found');

      // Check status again inside transaction to prevent race conditions
      if (attempt.status !== 'in_progress') {
        throw ApiError.badRequest('Attempt is not in progress');
      }

      const now = new Date();
      const targetStatus = now > attempt.expiresAt ? 'auto_submitted' : 'submitted';

      // Grade the attempt
      const questions = await Question.find({ questionnaire: attempt.questionnaire })
        .select('+correctOptionIds')
        .session(session)
        .lean();
      const questionMap = new Map(questions.map(q => [q._id.toString(), q]));

      const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0);

      let totalScore = 0;
      const processedAnswers = attempt.answers.map(ans => {
        const plainAns = ans.toObject ? ans.toObject() : ans;
        const question = questionMap.get(plainAns.question.toString());
        if (!question) return { ...plainAns, isCorrect: false, marksAwarded: 0 };

        const selected = plainAns.selectedOptionIds || [];
        const isCorrect =
          question.correctOptionIds.length === selected.length &&
          selected.every(id => question.correctOptionIds.includes(id));

        const marks = isCorrect ? question.marks || 1 : -(question.negativeMarks || 0);
        totalScore += marks;

        return {
          ...plainAns,
          isCorrect,
          marksAwarded: marks,
        };
      });

      let passMarks = attempt.passMarks;
      if (passMarks === undefined || passMarks === null) {
        const qnr = await Questionnaire.findById(attempt.questionnaire)
          .select('passMarks')
          .session(session)
          .lean();
        passMarks = qnr?.passMarks ?? 0;
      }

      const percentage = totalMarks > 0 ? (totalScore / totalMarks) * 100 : 0;
      const passed = totalScore >= passMarks;

      const updatedAttempt = await Attempt.findOneAndUpdate(
        { _id: attemptId, trainee: traineeId, status: 'in_progress' },
        {
          $set: {
            status: targetStatus,
            submittedAt: now,
            answers: processedAnswers,
            score: totalScore,
            totalMarks,
            percentage,
            passed,
          },
        },
        { returnDocument: 'after', session }
      );

      if (!updatedAttempt) {
        throw ApiError.badRequest('Attempt is not in progress');
      }

      return {
        attempt: {
          ...updatedAttempt.toObject(),
          passed: updatedAttempt.passed,
          percentage: updatedAttempt.percentage,
        },
      };
    });
  },

  async getAttempt(attemptId, userId, userRole, includeAnswers = false) {
    const attempt = await Attempt.findById(attemptId)
      .populate('questionnaire', 'title showAnswersAfter')
      .lean();

    if (!attempt) throw ApiError.notFound('Attempt not found');

    if (userRole === 'trainee' && attempt.trainee.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your attempt');
    }
    if (userRole === 'trainer') {
      const questionnaire = await mongoose
        .model('Questionnaire')
        .findById(attempt.questionnaire._id)
        .lean();
      if (!questionnaire || questionnaire.createdBy.toString() !== userId.toString()) {
        throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
      }
    }

    if (!includeAnswers && userRole === 'trainee') {
      const showAnswersAfter = attempt.questionnaire?.showAnswersAfter || 'never';
      if (showAnswersAfter === 'never') {
        attempt.answers = attempt.answers.map(a => ({
          question: a.question,
          selectedOptionIds: a.selectedOptionIds,
        }));
      }
    }

    return attempt;
  },

  async listMyAttempts(traineeId, { page = 1, limit = 20, status, sort = '-createdAt' } = {}) {
    const filter = { trainee: traineeId };
    if (status) filter.status = status;

    const [items, total] = await Promise.all([
      Attempt.find(filter)
        .populate('questionnaire', 'title')
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Attempt.countDocuments(filter),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  },

  async listQuestionnaireAttempts(
    questionnaireId,
    userId,
    userRole,
    { page = 1, limit = 20, status, sort = 'createdAt' } = {}
  ) {
    const questionnaire = await mongoose.model('Questionnaire').findById(questionnaireId).lean();
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }

    const filter = { questionnaire: questionnaireId };
    if (status) filter.status = status;

    const [items, total] = await Promise.all([
      Attempt.find(filter)
        .populate('trainee', 'name email')
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Attempt.countDocuments(filter),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  },

  // For auto-submit job
  async autoSubmitExpired() {
    const now = new Date();
    const expiredAttempts = await Attempt.find({
      status: 'in_progress',
      expiresAt: { $lt: now },
    }).session(null);

    let processed = 0;
    for (const attempt of expiredAttempts) {
      attempt.status = 'auto_submitted';
      attempt.submittedAt = now;

      // Grade the attempt
      const questions = await Question.find({ questionnaire: attempt.questionnaire })
        .select('+correctOptionIds')
        .lean();
      const questionMap = new Map(questions.map(q => [q._id.toString(), q]));

      const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0);

      let totalScore = 0;
      attempt.answers = attempt.answers.map(ans => {
        const question = questionMap.get(ans.question.toString());
        if (!question) return { ...ans, isCorrect: false, marksAwarded: 0 };

        const selected = ans.selectedOptionIds || [];
        const isCorrect =
          question.correctOptionIds.length === selected.length &&
          selected.every(id => question.correctOptionIds.includes(id));

        const marks = isCorrect ? question.marks || 1 : -(question.negativeMarks || 0);
        totalScore += marks;

        return { ...ans, isCorrect, marksAwarded: marks };
      });

      let passMarks = attempt.passMarks;
      if (passMarks === undefined || passMarks === null) {
        const qnr = await Questionnaire.findById(attempt.questionnaire).select('passMarks').lean();
        passMarks = qnr?.passMarks ?? 0;
      }

      attempt.score = totalScore;
      attempt.totalMarks = totalMarks;
      attempt.percentage = attempt.totalMarks > 0 ? (totalScore / attempt.totalMarks) * 100 : 0;
      attempt.passed = totalScore >= passMarks;

      await attempt.save();
      processed++;
    }

    return { processed };
  },

  // For deadline reminder job
  async getUpcomingDeadlines(hours = [24, 1]) {
    const now = new Date();
    const results = {};

    for (const hour of hours) {
      const targetTime = new Date(now.getTime() + hour * 60 * 60 * 1000);
      const windowStart = new Date(targetTime.getTime() - 5 * 60 * 1000); // 5 min window
      const windowEnd = new Date(targetTime.getTime() + 5 * 60 * 1000);

      const questionnaires = await mongoose
        .model('Questionnaire')
        .find({
          status: 'published',
          deadline: { $gte: windowStart, $lte: windowEnd },
        })
        .lean();

      for (const q of questionnaires) {
        const enrollments = await mongoose
          .model('Enrollment')
          .find({
            course: q.course,
            status: { $in: ['enrolled', 'in_progress'] },
          })
          .populate('trainee', 'name email')
          .lean();

        for (const enr of enrollments) {
          const attemptExists = await Attempt.exists({
            questionnaire: q._id,
            trainee: enr.trainee._id,
            status: { $in: ['in_progress', 'submitted', 'auto_submitted'] },
          });

          if (!attemptExists) {
            results[hour] = results[hour] || [];
            results[hour].push({
              questionnaire: q,
              trainee: enr.trainee,
              deadline: q.deadline,
            });
          }
        }
      }
    }

    return results;
  },
};

export default attemptService;
