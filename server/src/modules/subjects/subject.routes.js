import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { subjectController } from './subject.controller.js';
import {
  createSubjectSchema,
  idParamSchema,
  listSubjectsQuerySchema,
  updateSubjectSchema,
} from './subject.validation.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize(),
  validate(listSubjectsQuerySchema),
  asyncHandler(subjectController.list)
);
router.post(
  '/',
  authorize('admin'),
  validate(createSubjectSchema),
  asyncHandler(subjectController.create)
);
router.patch(
  '/:id',
  authorize('admin'),
  validate(updateSubjectSchema),
  asyncHandler(subjectController.update)
);
router.delete(
  '/:id',
  authorize('admin'),
  validate(idParamSchema),
  asyncHandler(subjectController.deactivate)
);

export default router;
