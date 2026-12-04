import express from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { questionController } from './question.controller.js';
import {
  createQuestionSchema,
  updateQuestionSchema,
  deleteQuestionSchema,
  reorderSchema,
  importCsvSchema,
} from './question.validation.js';

const router = express.Router({ mergeParams: true });

router.post(
  '/',
  authenticate,
  authorize('trainer', 'admin'),
  validate(createQuestionSchema),
  questionController.create
);

router.patch(
  '/reorder',
  authenticate,
  authorize('trainer', 'admin'),
  validate(reorderSchema),
  questionController.reorder
);

router.post(
  '/import',
  authenticate,
  authorize('trainer', 'admin'),
  validate(importCsvSchema),
  questionController.importCsv
);

router.patch(
  '/:id',
  authenticate,
  authorize('trainer', 'admin'),
  validate(updateQuestionSchema),
  questionController.update
);

router.delete(
  '/:id',
  authenticate,
  authorize('trainer', 'admin'),
  validate(deleteQuestionSchema),
  questionController.delete
);

export default router;
