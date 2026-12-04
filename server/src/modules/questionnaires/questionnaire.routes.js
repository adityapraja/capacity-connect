import express from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { questionnaireController } from './questionnaire.controller.js';
import {
  createQuestionnaireSchema,
  updateQuestionnaireSchema,
  statusSchema,
  duplicateSchema,
  deleteSchema,
  listQuerySchema,
  detailParamsSchema,
} from './questionnaire.validation.js';

const router = express.Router();

router.get(
  '/',
  authenticate,
  authorize('trainee', 'trainer', 'admin'),
  validate(listQuerySchema),
  questionnaireController.list
);

router.post(
  '/',
  authenticate,
  authorize('trainer', 'admin'),
  validate(createQuestionnaireSchema),
  questionnaireController.create
);

router.get(
  '/:id',
  authenticate,
  authorize('trainee', 'trainer', 'admin'),
  validate(detailParamsSchema),
  questionnaireController.getById
);

router.patch(
  '/:id',
  authenticate,
  authorize('trainer', 'admin'),
  validate(updateQuestionnaireSchema),
  questionnaireController.update
);

router.patch(
  '/:id/status',
  authenticate,
  authorize('trainer', 'admin'),
  validate(statusSchema),
  questionnaireController.updateStatus
);

router.post(
  '/:id/duplicate',
  authenticate,
  authorize('trainer', 'admin'),
  validate(duplicateSchema),
  questionnaireController.duplicate
);

router.delete(
  '/:id',
  authenticate,
  authorize('trainer', 'admin'),
  validate(deleteSchema),
  questionnaireController.delete
);

router.get(
  '/:id/questions',
  authenticate,
  authorize('trainer', 'admin'),
  validate(detailParamsSchema),
  questionnaireController.getQuestions
);

export default router;
