import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { feedbackController } from './feedback.controller.js';
import {
  createFeedbackSchema,
  feedbackSummaryQuerySchema,
  idParamSchema,
  listFeedbackQuerySchema,
  updateFeedbackSchema,
} from './feedback.validation.js';

const router = Router();

router.use(authenticate);

router.get(
  '/summary',
  authorize('trainer', 'admin'),
  validate(feedbackSummaryQuerySchema),
  asyncHandler(feedbackController.summary)
);
router.get(
  '/',
  authorize(),
  validate(listFeedbackQuerySchema),
  asyncHandler(feedbackController.list)
);
router.post(
  '/',
  authorize('trainee'),
  validate(createFeedbackSchema),
  asyncHandler(feedbackController.create)
);
router.patch(
  '/:id',
  authorize('trainee', 'admin'),
  validate(updateFeedbackSchema),
  asyncHandler(feedbackController.update)
);
router.delete(
  '/:id',
  authorize('admin'),
  validate(idParamSchema),
  asyncHandler(feedbackController.remove)
);

export default router;
