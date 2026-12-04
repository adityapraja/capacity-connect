import { Question } from './index.js';
import { Questionnaire } from '../questionnaires/index.js';
import { questionnaireService } from '../questionnaires/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { withTransactionOrFallback } from '../../utils/withTransaction.js';

const runWithTx = withTransactionOrFallback;

const sanitizeHtml = text => text.replace(/<[^>]*>/g, '').trim();

export const questionService = {
  async create(questionnaireId, data, userId, userRole) {
    const questionnaire = await Questionnaire.findById(questionnaireId);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (questionnaire.status !== 'draft') {
      throw ApiError.badRequest('Cannot add questions to non-draft questionnaire');
    }

    const cleanData = {
      ...data,
      text: sanitizeHtml(data.text),
      options: data.options.map(o => ({ id: o.id, text: sanitizeHtml(o.text) })),
      explanation: data.explanation ? sanitizeHtml(data.explanation) : undefined,
    };

    const question = new Question({ ...cleanData, questionnaire: questionnaireId });
    await question.save();

    await questionnaireService.recomputeTotals(questionnaireId);
    return Question.findById(question._id).select('+correctOptionIds +explanation').lean();
  },

  async createBulk(questionnaireId, questionsData, userId, userRole) {
    const questionnaire = await Questionnaire.findById(questionnaireId);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (questionnaire.status !== 'draft') {
      throw ApiError.badRequest('Cannot add questions to non-draft questionnaire');
    }

    return runWithTx(async session => {
      const questions = questionsData.map((q, index) => ({
        ...q,
        text: sanitizeHtml(q.text),
        options: q.options.map(o => ({ id: o.id, text: sanitizeHtml(o.text) })),
        explanation: q.explanation ? sanitizeHtml(q.explanation) : undefined,
        questionnaire: questionnaireId,
        order: q.order ?? index + 1,
      }));
      await Question.insertMany(questions, { session });
      await questionnaireService.recomputeTotals(questionnaireId, session);
      return questions.length;
    });
  },

  async update(id, data, userId, userRole) {
    const question = await Question.findById(id).populate('questionnaire');
    if (!question) throw ApiError.notFound('Question not found');

    if (
      userRole === 'trainer' &&
      question.questionnaire.createdBy.toString() !== userId.toString()
    ) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (question.questionnaire.status !== 'draft') {
      throw ApiError.badRequest('Cannot update questions in non-draft questionnaire');
    }

    const cleanData = { ...data };
    if (data.text) cleanData.text = sanitizeHtml(data.text);
    if (data.options)
      cleanData.options = data.options.map(o => ({ id: o.id, text: sanitizeHtml(o.text) }));
    if (data.explanation) cleanData.explanation = sanitizeHtml(data.explanation);

    Object.assign(question, cleanData);
    await question.save();

    await questionnaireService.recomputeTotals(question.questionnaire._id);
    return Question.findById(question._id).select('+correctOptionIds +explanation').lean();
  },

  async delete(id, userId, userRole) {
    const question = await Question.findById(id).populate('questionnaire');
    if (!question) throw ApiError.notFound('Question not found');

    if (
      userRole === 'trainer' &&
      question.questionnaire.createdBy.toString() !== userId.toString()
    ) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (question.questionnaire.status !== 'draft') {
      throw ApiError.badRequest('Cannot delete questions from non-draft questionnaire');
    }

    const questionnaireId = question.questionnaire._id;
    await question.deleteOne();
    await questionnaireService.recomputeTotals(questionnaireId);
    return { deleted: true };
  },

  async reorder(questionnaireId, order, userId, userRole) {
    const questionnaire = await Questionnaire.findById(questionnaireId);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (questionnaire.status !== 'draft') {
      throw ApiError.badRequest('Cannot reorder questions in non-draft questionnaire');
    }

    return runWithTx(async session => {
      const bulkOps = order.map((questionId, index) => ({
        updateOne: {
          filter: { _id: questionId, questionnaire: questionnaireId },
          update: { $set: { order: index + 1 } },
        },
      }));
      await Question.bulkWrite(bulkOps, { session });
    });
  },

  async importCsv(questionnaireId, csvText, userId, userRole) {
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) throw ApiError.badRequest('CSV must have header and at least one row');

    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const requiredHeaders = ['text', 'options', 'correct', 'marks', 'explanation'];
    const missing = requiredHeaders.filter(h => !headers.includes(h));
    if (missing.length)
      throw ApiError.badRequest(`Missing required columns: ${missing.join(', ')}`);

    const questionsData = [];
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',').map(v => v.trim());
      if (values.length !== headers.length) continue;

      const row = Object.fromEntries(headers.map((h, idx) => [h, values[idx]]));
      const options = row.options
        .split('|')
        .map((opt, idx) => ({ id: String.fromCharCode(97 + idx), text: opt }));
      const correctIds = row.correct.split('|').map(c => c.trim().toLowerCase());

      questionsData.push({
        text: row.text,
        options,
        correctOptionIds: correctIds,
        marks: parseInt(row.marks) || 1,
        negativeMarks: 0,
        explanation: row.explanation || '',
        order: questionsData.length + 1,
      });
    }

    return this.createBulk(questionnaireId, questionsData, userId, userRole);
  },
};

export default questionService;
