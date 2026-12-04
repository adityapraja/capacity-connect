import { enrollmentService } from './index.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { withTransactionOrFallback } from '../../utils/withTransaction.js';

const runWithTx = withTransactionOrFallback;

export const enrollmentController = {
  async enroll(req, res, next) {
    try {
      const enrollment = await runWithTx(session =>
        enrollmentService.enroll(req.user.id, req.params.courseId, session)
      );
      return ApiResponse.created(res, enrollment, 'Enrolled successfully');
    } catch (err) {
      next(err);
    }
  },

  async drop(req, res, next) {
    try {
      const enrollment = await runWithTx(session =>
        enrollmentService.drop(req.user.id, req.params.courseId, session)
      );
      return ApiResponse.ok(res, enrollment, 'Dropped successfully');
    } catch (err) {
      next(err);
    }
  },

  async getMyEnrollments(req, res, next) {
    try {
      const { page, limit, status, sort } = req.query;
      const result = await enrollmentService.getMyEnrollments(req.user.id, {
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

  async updateProgress(req, res, next) {
    try {
      const enrollment = await enrollmentService.updateProgress(
        req.params.id,
        req.user.id,
        req.body
      );
      return ApiResponse.ok(res, enrollment, 'Progress updated');
    } catch (err) {
      next(err);
    }
  },

  async getParticipants(req, res, next) {
    try {
      const { page, limit, status, sort } = req.query;
      const result = await enrollmentService.getParticipants(req.params.id, {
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

  async getAllAdmin(req, res, next) {
    try {
      const { page, limit, status, course, trainee, sort } = req.query;
      const result = await enrollmentService.getAllAdmin({
        page,
        limit,
        status,
        course,
        trainee,
        sort,
      });
      return ApiResponse.paginated(res, result.items, result.meta, 'Success');
    } catch (err) {
      next(err);
    }
  },
};

export default enrollmentController;
