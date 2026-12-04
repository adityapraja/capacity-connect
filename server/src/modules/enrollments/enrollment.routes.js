import express from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { enrollmentController } from './enrollment.controller.js';
import {
  enrollSchema,
  dropSchema,
  progressSchema,
  myEnrollmentsQuerySchema,
  participantsQuerySchema,
  adminEnrollmentsQuerySchema,
} from './enrollment.validation.js';

const router = express.Router();

router.post(
  '/courses/:courseId/enrollments',
  authenticate,
  authorize('trainee'),
  validate(enrollSchema),
  enrollmentController.enroll
);

router.delete(
  '/courses/:courseId/enrollments/me',
  authenticate,
  authorize('trainee'),
  validate(dropSchema),
  enrollmentController.drop
);

router.get(
  '/enrollments/me',
  authenticate,
  authorize('trainee'),
  validate(myEnrollmentsQuerySchema),
  enrollmentController.getMyEnrollments
);

router.patch(
  '/enrollments/:id/progress',
  authenticate,
  authorize('trainee'),
  validate(progressSchema),
  enrollmentController.updateProgress
);

router.get(
  '/courses/:id/participants',
  authenticate,
  authorize('trainer', 'admin'),
  validate(participantsQuerySchema),
  enrollmentController.getParticipants
);

router.get(
  '/enrollments',
  authenticate,
  authorize('admin'),
  validate(adminEnrollmentsQuerySchema),
  enrollmentController.getAllAdmin
);

export default router;
