import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { announcementController } from './announcement.controller.js';

const router = Router();

router.get('/', asyncHandler(announcementController.home));

export default router;
