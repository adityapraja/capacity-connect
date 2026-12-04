import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { usersController } from './users.controller.js';
import {
  approveUserSchema,
  bulkApproveSchema,
  changeRoleSchema,
  changeStatusSchema,
  idParamSchema,
  listUsersQuerySchema,
  rejectUserSchema,
} from './users.validation.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', validate(listUsersQuerySchema), asyncHandler(usersController.list));
router.get('/pending', validate(listUsersQuerySchema), asyncHandler(usersController.listPending));
router.post(
  '/bulk-approve',
  validate(bulkApproveSchema),
  asyncHandler(usersController.bulkApprove)
);
router.get('/:id', validate(idParamSchema), asyncHandler(usersController.getById));
router.patch('/:id/approve', validate(approveUserSchema), asyncHandler(usersController.approve));
router.patch('/:id/reject', validate(rejectUserSchema), asyncHandler(usersController.reject));
router.patch('/:id/role', validate(changeRoleSchema), asyncHandler(usersController.changeRole));
router.patch(
  '/:id/status',
  validate(changeStatusSchema),
  asyncHandler(usersController.changeStatus)
);
router.delete('/:id', validate(idParamSchema), asyncHandler(usersController.remove));

export default router;
