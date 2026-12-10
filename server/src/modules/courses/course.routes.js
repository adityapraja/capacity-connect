import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { courseController } from './course.controller.js';
import {
  assignTrainersSchema,
  changeCourseStatusSchema,
  createCourseSchema,
  idParamSchema,
  listCoursesQuerySchema,
  listParticipantsQuerySchema,
  listPublicCoursesQuerySchema,
  publicIdOrSlugParamSchema,
  updateCourseSchema,
} from './course.validation.js';

const router = Router();

router.get(
  '/public',
  validate(listPublicCoursesQuerySchema),
  asyncHandler(courseController.listPublic)
);
router.get(
  '/public/:idOrSlug',
  validate(publicIdOrSlugParamSchema),
  asyncHandler(courseController.getPublicDetail)
);

router.use(authenticate);

router.get('/', authorize(), validate(listCoursesQuerySchema), asyncHandler(courseController.list));
router.get('/:id', authorize(), validate(idParamSchema), asyncHandler(courseController.getById));
router.post(
  '/',
  authorize('admin'),
  validate(createCourseSchema),
  asyncHandler(courseController.create)
);
router.patch(
  '/:id',
  authorize('admin'),
  validate(updateCourseSchema),
  asyncHandler(courseController.update)
);
router.patch(
  '/:id/status',
  authorize('admin'),
  validate(changeCourseStatusSchema),
  asyncHandler(courseController.changeStatus)
);
router.put(
  '/:id/trainers',
  authorize('admin'),
  validate(assignTrainersSchema),
  asyncHandler(courseController.assignTrainers)
);
router.delete(
  '/:id',
  authorize('admin'),
  validate(idParamSchema),
  asyncHandler(courseController.remove)
);
router.get(
  '/:id/participants',
  authorize('trainer', 'admin'),
  validate(listParticipantsQuerySchema),
  asyncHandler(courseController.participants)
);

export default router;
