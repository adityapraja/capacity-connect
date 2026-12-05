import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { notificationsController } from './notifications.controller.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from './notifications.validation.js';

const router = Router();

router.use(authenticate, authorize());

router.get('/', validate(listNotificationsQuerySchema), asyncHandler(notificationsController.list));
router.patch('/read-all', asyncHandler(notificationsController.markAllRead));
router.patch(
  '/:id/read',
  validate(notificationIdParamSchema),
  asyncHandler(notificationsController.markRead)
);

export default router;
