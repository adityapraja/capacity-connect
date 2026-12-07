import { ApiResponse } from '../../utils/ApiResponse.js';
import { analyticsService } from './analytics.service.js';
import { reportsService } from './reports.service.js';

export const analyticsController = {
  overview: async (_req, res) => {
    const data = await analyticsService.getOverview();
    return ApiResponse.ok(res, data);
  },

  enrollments: async (req, res) => {
    const data = await analyticsService.getEnrollmentSeries(req.validated?.query ?? req.query);
    return ApiResponse.ok(res, data);
  },

  assessments: async (req, res) => {
    const data = await analyticsService.getAssessmentStats(req.validated?.query ?? req.query);
    return ApiResponse.ok(res, data);
  },

  participation: async (req, res) => {
    const data = await analyticsService.getParticipationStats(req.validated?.query ?? req.query);
    return ApiResponse.ok(res, data);
  },

  feedback: async (req, res) => {
    const data = await analyticsService.getFeedbackStats(req.validated?.query ?? req.query);
    return ApiResponse.ok(res, data);
  },

  certifications: async (req, res) => {
    const data = await analyticsService.getCertificationSeries(req.validated?.query ?? req.query);
    return ApiResponse.ok(res, data);
  },

  reconcileCounters: async (_req, res) => {
    const data = await analyticsService.reconcileCounters();
    return ApiResponse.ok(res, data, 'Counters reconciled');
  },

  exportReport: async (req, res) => {
    const { type } = req.validated?.params ?? req.params;
    const query = req.validated?.query ?? req.query;
    const { buffer, filename, contentType } = await reportsService.exportReport(
      type,
      query,
      req.user,
      {
        ip: req.ip,
        requestId: req.requestId,
      }
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  },
};

export default analyticsController;
