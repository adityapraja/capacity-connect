import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { auditController } from './audit.controller.js';
import { listAuditLogsQuerySchema } from './audit.validation.js';

const router = Router();

router.use(authenticate, authorize('admin'));
router.get('/', validate(listAuditLogsQuerySchema), asyncHandler(auditController.list));

export default router;
