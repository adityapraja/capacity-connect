import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { analyticsController } from './analytics.controller.js';
import {
  assessmentsQuerySchema,
  dateRangeQuerySchema,
  timeSeriesQuerySchema,
} from './analytics.validation.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/overview', asyncHandler(analyticsController.overview));
router.get(
  '/enrollments',
  validate(timeSeriesQuerySchema),
  asyncHandler(analyticsController.enrollments)
);
router.get(
  '/assessments',
  validate(assessmentsQuerySchema),
  asyncHandler(analyticsController.assessments)
);
router.get(
  '/participation',
  validate(dateRangeQuerySchema),
  asyncHandler(analyticsController.participation)
);
router.get('/feedback', validate(dateRangeQuerySchema), asyncHandler(analyticsController.feedback));
router.get(
  '/certifications',
  validate(timeSeriesQuerySchema),
  asyncHandler(analyticsController.certifications)
);

export default router;
