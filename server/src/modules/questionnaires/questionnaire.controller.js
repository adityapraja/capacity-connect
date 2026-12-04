import { questionnaireService } from './index.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { withTransactionOrFallback } from '../../utils/withTransaction.js';

const runWithTx = withTransactionOrFallback;

export const questionnaireController = {
  async create(req, res, next) {
    try {
      const questionnaire = await runWithTx((session) =>
        questionnaireService.create(req.body, req.user.id)
      );
      return ApiResponse.created(res, questionnaire, 'Questionnaire created');
    } catch (err) {
      next(err);
    }
  },

  async list(req, res, next) {
    try {
      const result = await questionnaireService.list(req.query, req.user.id, req.user.role);
      return ApiResponse.paginated(res, result.items, result.meta, 'Success');
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const includeAnswers = ['trainer', 'admin'].includes(req.user.role);
      const questionnaire = await questionnaireService.getById(
        req.params.id,
        req.user.id,
        req.user.role,
        includeAnswers
      );
      return ApiResponse.ok(res, questionnaire, 'Success');
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const questionnaire = await questionnaireService.update(
        req.params.id,
        req.body,
        req.user.id,
        req.user.role
      );
      return ApiResponse.ok(res, questionnaire, 'Questionnaire updated');
    } catch (err) {
      next(err);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const questionnaire = await questionnaireService.updateStatus(
        req.params.id,
        req.body.status,
        req.user.id,
        req.user.role
      );
      return ApiResponse.ok(res, questionnaire, `Questionnaire ${req.body.status}`);
    } catch (err) {
      next(err);
    }
  },

  async duplicate(req, res, next) {
    try {
      const questionnaire = await runWithTx((session) =>
        questionnaireService.duplicate(req.params.id, req.user.id, req.user.role)
      );
      return ApiResponse.created(res, questionnaire, 'Questionnaire duplicated');
    } catch (err) {
      next(err);
    }
  },

  async delete(req, res, next) {
    try {
      const result = await questionnaireService.delete(req.params.id, req.user.id, req.user.role);
      return ApiResponse.ok(res, result, result.archived ? 'Questionnaire archived' : 'Questionnaire deleted');
    } catch (err) {
      next(err);
    }
  },

  async getQuestions(req, res, next) {
    try {
      const questions = await questionnaireService.getQuestions(req.params.id, req.user.id, req.user.role);
      return ApiResponse.ok(res, questions, 'Success');
    } catch (err) {
      next(err);
    }
  },
};

export default questionnaireController;