import { questionService } from './index.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { withTransactionOrFallback } from '../../utils/withTransaction.js';

const runWithTx = withTransactionOrFallback;

export const questionController = {
  async create(req, res, next) {
    try {
      const question = await runWithTx(() =>
        questionService.create(req.params.id, req.body, req.user.id, req.user.role)
      );
      return ApiResponse.created(res, question, 'Question added');
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const question = await questionService.update(
        req.params.id,
        req.body,
        req.user.id,
        req.user.role
      );
      return ApiResponse.ok(res, question, 'Question updated');
    } catch (err) {
      next(err);
    }
  },

  async delete(req, res, next) {
    try {
      const result = await questionService.delete(req.params.id, req.user.id, req.user.role);
      return ApiResponse.ok(res, result, 'Question deleted');
    } catch (err) {
      next(err);
    }
  },

  async reorder(req, res, next) {
    try {
      await runWithTx(() =>
        questionService.reorder(req.params.id, req.body.order, req.user.id, req.user.role)
      );
      return ApiResponse.ok(res, { order: req.body.order }, 'Questions reordered');
    } catch (err) {
      next(err);
    }
  },

  async importCsv(req, res, next) {
    try {
      const count = await runWithTx(() =>
        questionService.importCsv(req.params.id, req.body.csv, req.user.id, req.user.role)
      );
      return ApiResponse.ok(res, { imported: count }, `${count} questions imported`);
    } catch (err) {
      next(err);
    }
  },
};

export default questionController;
