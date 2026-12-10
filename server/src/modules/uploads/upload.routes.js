import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { ipKeyGenerator } from '../../utils/rateLimitKey.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { uploadController } from './upload.controller.js';
import { presignUploadSchema } from './upload.validation.js';

const router = Router();

const uploadPresignLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.user?.id || ipKeyGenerator(req.ip),
  handler: (_req, _res, next) => {
    next(ApiError.rateLimited('Upload presign limit reached (20 requests per hour).'));
  },
});

router.use(authenticate);

router.post(
  '/presign',
  authorize(),
  uploadPresignLimiter,
  validate(presignUploadSchema),
  asyncHandler(uploadController.presign)
);

export default router;
