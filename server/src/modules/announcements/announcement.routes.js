import { Router } from 'express';
import { authenticate, authorize, optionalAuthenticate } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { announcementController } from './announcement.controller.js';
import {
  createAnnouncementSchema,
  idParamSchema,
  listAnnouncementsQuerySchema,
  updateAnnouncementSchema,
} from './announcement.validation.js';

const router = Router();

router.get(
  '/',
  optionalAuthenticate,
  validate(listAnnouncementsQuerySchema),
  asyncHandler(announcementController.list)
);

router.get(
  '/:id',
  optionalAuthenticate,
  validate(idParamSchema),
  asyncHandler(announcementController.detail)
);

router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate(createAnnouncementSchema),
  asyncHandler(announcementController.create)
);

router.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(updateAnnouncementSchema),
  asyncHandler(announcementController.update)
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(idParamSchema),
  asyncHandler(announcementController.remove)
);

export default router;
