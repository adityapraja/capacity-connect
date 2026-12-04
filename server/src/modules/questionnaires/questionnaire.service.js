import mongoose from 'mongoose';
import { Questionnaire } from './index.js';
import { Question } from '../questions/index.js';
import { Course } from '../courses/index.js';
import { ApiError } from '../../utils/ApiError.js';

const recomputeTotals = async (questionnaireId, session = null) => {
  const questions = await Question.find({ questionnaire: questionnaireId }).session(session).lean();
  const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0);
  const questionCount = questions.length;
  await Questionnaire.findByIdAndUpdate(questionnaireId, { totalMarks, questionCount }, { session, new: true });
  return { totalMarks, questionCount };
};

export const questionnaireService = {
  async create(data, trainerId) {
    const course = await Course.findById(data.course);
    if (!course) throw ApiError.notFound('Course not found');

    const isTrainer = course.trainers.some(t => t.toString() === trainerId.toString());
    if (!isTrainer) throw ApiError.forbidden('FORBIDDEN', 'Not a trainer of this course');

    const questionnaire = new Questionnaire({ ...data, createdBy: trainerId });
    await questionnaire.save();
    return questionnaire;
  },

  async list(filters = {}, userId, userRole) {
    const { page = 1, limit = 20, course, subject, status, sort = '-createdAt' } = filters;
    const filter = {};

    if (course) filter.course = course;
    if (subject) filter.subject = subject;
    if (status) filter.status = status;

    if (userRole === 'trainer') {
      filter.createdBy = userId;
    } else if (userRole === 'trainee') {
      filter.status = 'published';
    }

    const [items, total] = await Promise.all([
      Questionnaire.find(filter)
        .populate('course', 'title slug')
        .populate('subject', 'name code')
        .populate('createdBy', 'name')
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Questionnaire.countDocuments(filter),
    ]);

    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  },

  async getById(id, userId, userRole, includeAnswers = false) {
    const questionnaire = await Questionnaire.findById(id)
      .populate('course', 'title slug')
      .populate('subject', 'name code')
      .populate('createdBy', 'name')
      .lean();

    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (userRole === 'trainee' && questionnaire.status !== 'published') {
      throw ApiError.forbidden('NOT_ENROLLED', 'Questionnaire not available');
    }

    if (includeAnswers && (userRole === 'trainer' || userRole === 'admin')) {
      const questions = await Question.find({ questionnaire: id }).sort({ order: 1 }).lean();
      return { ...questionnaire, questions };
    }

    return questionnaire;
  },

  async update(id, data, userId, userRole) {
    const questionnaire = await Questionnaire.findById(id);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (questionnaire.status !== 'draft') {
      throw ApiError.badRequest('Cannot update non-draft questionnaire');
    }

    Object.assign(questionnaire, data);
    await questionnaire.save();
    return questionnaire;
  },

  async updateStatus(id, status, userId, userRole) {
    const questionnaire = await Questionnaire.findById(id);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }

    if (status === 'published' && questionnaire.status !== 'draft') {
      throw ApiError.badRequest('Only draft questionnaires can be published');
    }
    if (status === 'closed' && !['published', 'draft'].includes(questionnaire.status)) {
      throw ApiError.badRequest('Cannot close questionnaire in current state');
    }

    questionnaire.status = status;
    await questionnaire.save();
    return questionnaire;
  },

  async duplicate(id, userId, userRole) {
    const questionnaire = await Questionnaire.findById(id);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }

    const questions = await Question.find({ questionnaire: id }).sort({ order: 1 }).lean();

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const newQuestionnaire = new Questionnaire({
        ...questionnaire.toObject(),
        _id: new mongoose.Types.ObjectId(),
        title: `${questionnaire.title} (Copy)`,
        status: 'draft',
        createdBy: userId,
        totalMarks: 0,
        questionCount: 0,
      });
      delete newQuestionnaire.createdAt;
      delete newQuestionnaire.updatedAt;
      delete newQuestionnaire.__v;
      await newQuestionnaire.save({ session });

      if (questions.length > 0) {
        const newQuestions = questions.map((q, index) => ({
          ...q,
          _id: new mongoose.Types.ObjectId(),
          questionnaire: newQuestionnaire._id,
          order: index + 1,
        }));
        await Question.insertMany(newQuestions, { session });
        await recomputeTotals(newQuestionnaire._id, session);
      }

      await session.commitTransaction();
      return newQuestionnaire;
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      await session.endSession();
    }
  },

  async delete(id, userId, userRole) {
    const questionnaire = await Questionnaire.findById(id);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }

    const attemptsExist = await mongoose.connection.collections.attempts?.findOne({ questionnaire: id });
    if (attemptsExist) {
      questionnaire.status = 'closed';
      questionnaire.isDeleted = true;
      questionnaire.deletedAt = new Date();
      await questionnaire.save();
      return { archived: true };
    }

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      await Question.deleteMany({ questionnaire: id }, { session });
      await questionnaire.deleteOne({ session });
      await session.commitTransaction();
      return { deleted: true };
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      await session.endSession();
    }
  },

  async getQuestions(id, userId, userRole) {
    const questionnaire = await Questionnaire.findById(id);
    if (!questionnaire) throw ApiError.notFound('Questionnaire not found');

    if (userRole === 'trainer' && questionnaire.createdBy.toString() !== userId.toString()) {
      throw ApiError.forbidden('FORBIDDEN', 'Not your questionnaire');
    }
    if (userRole === 'trainee') {
      throw ApiError.forbidden('FORBIDDEN', 'Trainees cannot access questions with answers');
    }

    const questions = await Question.find({ questionnaire: id })
      .select('+correctOptionIds +explanation')
      .sort({ order: 1 })
      .lean();
    return questions;
  },

  recomputeTotals,
};

export default questionnaireService;