import { ApiResponse } from '../../utils/ApiResponse.js';
import { profilesService } from './profiles.service.js';

export async function getMe(req, res) {
  const profile = await profilesService.getMyProfile(req.user.id);
  return ApiResponse.ok(res, profile);
}

export async function replaceMe(req, res) {
  const profile = await profilesService.replaceMyProfile(req.user.id, req.body, req.user.role);
  return ApiResponse.ok(res, profile, 'Profile updated successfully.');
}

export async function updateAvatar(req, res) {
  const profile = await profilesService.updateAvatar(req.user.id, {
    file: req.file,
    body: req.body,
  });
  return ApiResponse.ok(res, profile, 'Avatar updated successfully.');
}

export function createSectionHandlers(section) {
  return {
    add: async (req, res) => {
      const item = await profilesService.addSectionItem(req.user.id, section, req.body);
      return ApiResponse.created(res, item, 'Profile item added.');
    },
    update: async (req, res) => {
      const item = await profilesService.updateSectionItem(
        req.user.id,
        section,
        req.params.itemId,
        req.body
      );
      return ApiResponse.ok(res, item, 'Profile item updated.');
    },
    remove: async (req, res) => {
      const data = await profilesService.removeSectionItem(req.user.id, section, req.params.itemId);
      return ApiResponse.ok(res, data, 'Profile item removed.');
    },
  };
}

export async function getPublicProfile(req, res) {
  const profile = await profilesService.getPublicProfile(req.params.userId, req.user);
  return ApiResponse.ok(res, profile);
}

export const profilesController = {
  getMe,
  replaceMe,
  updateAvatar,
  createSectionHandlers,
  getPublicProfile,
};

export default profilesController;
