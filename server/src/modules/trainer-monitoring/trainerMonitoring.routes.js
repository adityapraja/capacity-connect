import express from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { trainerMonitoringController } from './trainerMonitoring.controller.js';
import {
  participationQuerySchema,
  performanceParamsSchema,
  traineeResultsQuerySchema,
  exportParamsSchema,
} from './trainerMonitoring.validation.js';

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Trainer Monitoring
 *   description: Trainer dashboard and monitoring endpoints
 */

/**
 * @swagger
 * /api/v1/trainer/dashboard/summary:
 *   get:
 *     summary: Get trainer dashboard summary
 *     tags: [Trainer Monitoring]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard summary retrieved
 */
router.get(
  '/trainer/dashboard/summary',
  authenticate,
  authorize('trainer', 'admin'),
  trainerMonitoringController.getDashboardSummary
);

/**
 * @swagger
 * /api/v1/trainer/questionnaires/{id}/participation:
 *   get:
 *     summary: Get participation data for a questionnaire
 *     tags: [Trainer Monitoring]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Questionnaire ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [not_started, in_progress, submitted, auto_submitted]
 *     responses:
 *       200:
 *         description: Participation data retrieved
 */
router.get(
  '/trainer/questionnaires/:id/participation',
  authenticate,
  authorize('trainer', 'admin'),
  validate(participationQuerySchema),
  trainerMonitoringController.getParticipation
);

/**
 * @swagger
 * /api/v1/trainer/questionnaires/{id}/performance:
 *   get:
 *     summary: Get performance analytics for a questionnaire
 *     tags: [Trainer Monitoring]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Questionnaire ID
 *     responses:
 *       200:
 *         description: Performance analytics retrieved
 */
router.get(
  '/trainer/questionnaires/:id/performance',
  authenticate,
  authorize('trainer', 'admin'),
  validate(performanceParamsSchema),
  trainerMonitoringController.getPerformance
);

/**
 * @swagger
 * /api/v1/trainer/questionnaires/{id}/trainee-results:
 *   get:
 *     summary: Get paginated trainee results for a questionnaire
 *     tags: [Trainer Monitoring]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Questionnaire ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [in_progress, submitted, auto_submitted]
 *     responses:
 *       200:
 *         description: Trainee results retrieved
 */
router.get(
  '/trainer/questionnaires/:id/trainee-results',
  authenticate,
  authorize('trainer', 'admin'),
  validate(traineeResultsQuerySchema),
  trainerMonitoringController.getTraineeResults
);

/**
 * @swagger
 * /api/v1/trainer/questionnaires/{id}/export:
 *   get:
 *     summary: Export questionnaire results as CSV
 *     tags: [Trainer Monitoring]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Questionnaire ID
 *     responses:
 *       200:
 *         description: CSV file downloaded
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 */
router.get(
  '/trainer/questionnaires/:id/export',
  authenticate,
  authorize('trainer', 'admin'),
  validate(exportParamsSchema),
  trainerMonitoringController.exportResults
);

export default router;
