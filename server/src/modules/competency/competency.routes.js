import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { competencyController } from './competency.controller.js';
import {
  competencyIdParamSchema,
  createCompetencySchema,
  listCompetenciesQuerySchema,
  matchCompetencyQuerySchema,
  matrixCompetencyQuerySchema,
  recommendationsQuerySchema,
  updateCompetencySchema,
  verifyCompetencySchema,
} from './competency.validation.js';

const router = Router();

router.use(authenticate);

router.get(
  '/recommendations',
  authorize('trainee', 'trainer', 'admin'),
  validate(recommendationsQuerySchema),
  asyncHandler(competencyController.recommendations)
);
router.get(
  '/match',
  authorize('admin'),
  validate(matchCompetencyQuerySchema),
  asyncHandler(competencyController.match)
);
router.get(
  '/matrix',
  authorize('admin'),
  validate(matrixCompetencyQuerySchema),
  asyncHandler(competencyController.matrix)
);
router.get(
  '/',
  authorize('trainer', 'admin'),
  validate(listCompetenciesQuerySchema),
  asyncHandler(competencyController.list)
);
router.post(
  '/',
  authorize('trainer', 'admin'),
  validate(createCompetencySchema),
  asyncHandler(competencyController.create)
);
router.patch(
  '/:id',
  authorize('trainer', 'admin'),
  validate(updateCompetencySchema),
  asyncHandler(competencyController.update)
);
router.patch(
  '/:id/verify',
  authorize('admin'),
  validate(verifyCompetencySchema),
  asyncHandler(competencyController.verify)
);
router.delete(
  '/:id',
  authorize('trainer', 'admin'),
  validate(competencyIdParamSchema),
  asyncHandler(competencyController.remove)
);

export default router;
