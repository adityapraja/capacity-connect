import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { libraryController } from './library.controller.js';
import { createLibraryItemSchema, listLibraryItemsQuerySchema } from './library.validation.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(),
  validate(listLibraryItemsQuerySchema),
  asyncHandler(libraryController.list)
);
router.post(
  '/',
  authorize('trainer', 'admin'),
  validate(createLibraryItemSchema),
  asyncHandler(libraryController.create)
);

export default router;
