import express from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { attemptController } from './attempt.controller.js';
import {
  startAttemptSchema,
  autosaveSchema,
  submitSchema,
  getAttemptSchema,
  listMyAttemptsSchema,
  listQuestionnaireAttemptsSchema,
} from './attempt.validation.js';

const router = express.Router();

router.post(
  '/questionnaires/:id/attempts',
  authenticate,
  authorize('trainee'),
  validate(startAttemptSchema),
  attemptController.start
);

router.patch(
  '/attempts/:id/answers',
  authenticate,
  authorize('trainee'),
  validate(autosaveSchema),
  attemptController.autosave
);

router.post(
  '/attempts/:id/submit',
  authenticate,
  authorize('trainee'),
  validate(submitSchema),
  attemptController.submit
);

router.get(
  '/attempts/me',
  authenticate,
  authorize('trainee'),
  validate(listMyAttemptsSchema),
  attemptController.listMy
);

router.get(
  '/attempts/:id',
  authenticate,
  authorize('trainee', 'trainer', 'admin'),
  validate(getAttemptSchema),
  attemptController.get
);

router.get(
  '/questionnaires/:id/attempts',
  authenticate,
  authorize('trainer', 'admin'),
  validate(listQuestionnaireAttemptsSchema),
  attemptController.listQuestionnaireAttempts
);

export default router;
