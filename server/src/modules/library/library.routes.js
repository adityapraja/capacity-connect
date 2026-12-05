import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { libraryController } from './library.controller.js';
import {
  createLibraryItemSchema,
  idParamSchema,
  listLibraryItemsQuerySchema,
  updateLibraryItemSchema,
} from './library.validation.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(),
  validate(listLibraryItemsQuerySchema),
  asyncHandler(libraryController.list)
);
router.get(
  '/mine',
  authorize('trainer', 'admin'),
  validate(listLibraryItemsQuerySchema),
  asyncHandler(libraryController.listMine)
);
router.get('/:id', authorize(), validate(idParamSchema), asyncHandler(libraryController.detail));
router.get(
  '/:id/download',
  authorize(),
  validate(idParamSchema),
  asyncHandler(libraryController.download)
);
router.post(
  '/',
  authorize('trainer', 'admin'),
  validate(createLibraryItemSchema),
  asyncHandler(libraryController.create)
);
router.post(
  '/:id/complete',
  authorize('trainee'),
  validate(idParamSchema),
  asyncHandler(libraryController.complete)
);
router.patch(
  '/:id',
  authorize('trainer', 'admin'),
  validate(updateLibraryItemSchema),
  asyncHandler(libraryController.update)
);
router.delete(
  '/:id',
  authorize('trainer', 'admin'),
  validate(idParamSchema),
  asyncHandler(libraryController.remove)
);

export default router;
