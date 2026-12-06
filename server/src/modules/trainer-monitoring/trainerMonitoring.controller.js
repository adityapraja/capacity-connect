import { trainerMonitoringService } from './trainerMonitoring.service.js';
import { ApiResponse } from '../../utils/ApiResponse.js';

export const trainerMonitoringController = {
  /**
   * GET /api/v1/trainer/dashboard/summary
   * Returns summary stats for trainer's courses
   */
  async getDashboardSummary(req, res, next) {
    try {
      const summary = await trainerMonitoringService.getDashboardSummary(req.user.id);
      return ApiResponse.ok(res, summary, 'Dashboard summary retrieved');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/trainer/questionnaires/:id/participation
   * Returns participation data for a questionnaire
   */
  async getParticipation(req, res, next) {
    try {
      const { page, limit, status } = req.query;
      const result = await trainerMonitoringService.getParticipation(req.params.id, req.user.id, {
        page,
        limit,
        status,
      });
      return ApiResponse.paginated(res, result.items, result.meta, 'Participation retrieved');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/trainer/questionnaires/:id/performance
   * Returns performance analytics for a questionnaire
   */
  async getPerformance(req, res, next) {
    try {
      const performance = await trainerMonitoringService.getPerformance(req.params.id, req.user.id);
      return ApiResponse.ok(res, performance, 'Performance analytics retrieved');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/trainer/questionnaires/:id/trainee-results
   * Returns paginated trainee results for a questionnaire
   */
  async getTraineeResults(req, res, next) {
    try {
      const { page, limit, status } = req.query;
      const result = await trainerMonitoringService.getTraineeResults(req.params.id, req.user.id, {
        page,
        limit,
        status,
      });
      return ApiResponse.paginated(res, result.items, result.meta, 'Trainee results retrieved');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/trainer/questionnaires/:id/export
   * Returns CSV export of questionnaire results
   */
  async exportResults(req, res, next) {
    try {
      const csv = await trainerMonitoringService.exportResults(req.params.id, req.user.id);
      const questionnaire = await (
        await import('../questionnaires/index.js')
      ).Questionnaire.findById(req.params.id).lean();
      const filename = `questionnaire-${questionnaire?.title?.replace(/[^a-z0-9]/gi, '-') || 'results'}-${Date.now()}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(csv);
    } catch (err) {
      next(err);
    }
  },
};

export default trainerMonitoringController;
