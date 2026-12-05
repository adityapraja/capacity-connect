import { Router } from 'express';
import multer from 'multer';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { MAX_PROFILE_FILE_BYTES } from './profileUpload.utils.js';
import { profilesController } from './profiles.controller.js';
import {
  avatarSchema,
  createCertificateSchema,
  createExperienceSchema,
  createQualificationSchema,
  createSkillSchema,
  itemIdParamSchema,
  replaceProfileSchema,
  updateCertificateSchema,
  updateExperienceSchema,
  updateQualificationSchema,
  updateSkillSchema,
  userIdParamSchema,
} from './profiles.validation.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROFILE_FILE_BYTES },
});

function handleAvatarUpload(req, res, next) {
  upload.single('avatar')(req, res, err => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(ApiError.tooLarge('Avatar file must be 5 MB or smaller.'));
    }
    if (err) {
      return next(ApiError.badRequest(err.message));
    }
    return next();
  });
}

function mountSectionRoutes(router, section, schemas, roles = []) {
  const handlers = profilesController.createSectionHandlers(section);
  const guards = roles.length ? [authorize(...roles)] : [];
  const base = `/me/${section}`;

  router.post(base, ...guards, validate(schemas.create), asyncHandler(handlers.add));
  router.patch(
    `${base}/:itemId`,
    ...guards,
    validate(schemas.update),
    asyncHandler(handlers.update)
  );
  router.delete(
    `${base}/:itemId`,
    ...guards,
    validate(itemIdParamSchema),
    asyncHandler(handlers.remove)
  );
}

const router = Router();

router.use(authenticate);

router.get('/me', asyncHandler(profilesController.getMe));
router.put('/me', validate(replaceProfileSchema), asyncHandler(profilesController.replaceMe));
router.patch(
  '/me/avatar',
  handleAvatarUpload,
  validate(avatarSchema),
  asyncHandler(profilesController.updateAvatar)
);

mountSectionRoutes(router, 'qualifications', {
  create: createQualificationSchema,
  update: updateQualificationSchema,
});
mountSectionRoutes(router, 'experience', {
  create: createExperienceSchema,
  update: updateExperienceSchema,
});
mountSectionRoutes(router, 'skills', {
  create: createSkillSchema,
  update: updateSkillSchema,
});
mountSectionRoutes(
  router,
  'certificates',
  {
    create: createCertificateSchema,
    update: updateCertificateSchema,
  },
  ['trainee', 'trainer']
);

router.get(
  '/:userId',
  validate(userIdParamSchema),
  asyncHandler(profilesController.getPublicProfile)
);

export default router;
