import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { analyticsController } from './analytics.controller.js';
import { exportReportSchema } from './analytics.validation.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get(
  '/:type/export',
  validate(exportReportSchema),
  asyncHandler(analyticsController.exportReport)
);

export default router;
