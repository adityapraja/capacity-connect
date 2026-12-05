import { attemptService } from './index.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { withTransactionOrFallback } from '../../utils/withTransaction.js';

const runWithTx = withTransactionOrFallback;

export const attemptController = {
  async start(req, res, next) {
    try {
      const result = await runWithTx(session =>
        attemptService.startAttempt(req.user.id, req.params.id, session)
      );
      return ApiResponse.created(res, result, 'Attempt started');
    } catch (err) {
      next(err);
    }
  },

  async autosave(req, res, next) {
    try {
      const result = await attemptService.autosaveAnswers(
        req.params.id,
        req.user.id,
        req.body.answers
      );
      return ApiResponse.ok(res, result, 'Answers saved');
    } catch (err) {
      next(err);
    }
  },

  async submit(req, res, next) {
    try {
      const result = await attemptService.submitAttempt(req.params.id, req.user.id);
      return ApiResponse.ok(res, result, 'Attempt submitted');
    } catch (err) {
      next(err);
    }
  },

  async get(req, res, next) {
    try {
      const includeAnswers = ['trainer', 'admin'].includes(req.user.role);
      const attempt = await attemptService.getAttempt(
        req.params.id,
        req.user.id,
        req.user.role,
        includeAnswers
      );
      return ApiResponse.ok(res, attempt, 'Success');
    } catch (err) {
      next(err);
    }
  },

  async listMy(req, res, next) {
    try {
      const { page, limit, status, sort } = req.query;
      const result = await attemptService.listMyAttempts(req.user.id, {
        page,
        limit,
        status,
        sort,
      });
      return ApiResponse.paginated(res, result.items, result.meta, 'Success');
    } catch (err) {
      next(err);
    }
  },

  async listQuestionnaireAttempts(req, res, next) {
    try {
      const { page, limit, status, sort } = req.query;
      const result = await attemptService.listQuestionnaireAttempts(
        req.params.id,
        req.user.id,
        req.user.role,
        { page, limit, status, sort }
      );
      return ApiResponse.paginated(res, result.items, result.meta, 'Success');
    } catch (err) {
      next(err);
    }
  },
};

export default attemptController;
