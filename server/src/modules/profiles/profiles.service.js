import path from 'node:path';
import { ApiError } from '../../utils/ApiError.js';
import { competencyService } from '../competency/index.js';
import { uploadService } from '../uploads/index.js';
import { User } from '../users/index.js';
import { Profile } from './profile.model.js';
import {
  sanitizePlainText,
  validateFileKeyOwnership,
  validateSafeFileUrl,
  validateUploadedFile,
} from './profileUpload.utils.js';

const SANITIZE_TEXT_FIELDS = ['headline', 'bio', 'location', 'description'];

function sanitizeObject(obj = {}) {
  const copy = { ...obj };
  for (const field of SANITIZE_TEXT_FIELDS) {
    if (typeof copy[field] === 'string') {
      copy[field] = sanitizePlainText(copy[field]);
    }
  }
  return copy;
}

function validateCertificatePayload(item, userId) {
  const sanitized = sanitizeObject(item);
  if (sanitized.fileKey) {
    sanitized.fileKey = validateFileKeyOwnership(sanitized.fileKey, 'certificate', userId);
  }
  if (sanitized.fileUrl) {
    sanitized.fileUrl = validateSafeFileUrl(sanitized.fileUrl);
  }
  return sanitized;
}

async function getOrCreateProfileDoc(userId) {
  let profile = await Profile.findOne({ user: userId });
  if (!profile) {
    profile = await Profile.create({ user: userId });
  }
  return profile;
}

export async function getMyProfile(userId) {
  const profile = await getOrCreateProfileDoc(userId);
  return profile.toJSON();
}

export async function replaceMyProfile(userId, dto, actorRole) {
  if (dto.certificates && actorRole === 'admin') {
    throw ApiError.forbidden(
      'FORBIDDEN',
      'Only trainees and trainers may manage profile certificates.'
    );
  }

  const profile = await getOrCreateProfileDoc(userId);
  const clean = sanitizeObject(dto);

  if (clean.avatarKey !== undefined) {
    profile.avatarKey = clean.avatarKey
      ? validateFileKeyOwnership(clean.avatarKey, 'avatar', userId)
      : undefined;
  }
  if (clean.avatarUrl !== undefined) {
    profile.avatarUrl = clean.avatarUrl ? validateSafeFileUrl(clean.avatarUrl) : undefined;
  }

  for (const field of ['headline', 'bio', 'dateOfBirth', 'location', 'interests', 'skills']) {
    if (clean[field] !== undefined) {
      profile[field] = clean[field];
    }
  }
  if (clean.qualifications !== undefined) {
    profile.qualifications = clean.qualifications.map(sanitizeObject);
  }
  if (clean.experience !== undefined) {
    profile.experience = clean.experience.map(sanitizeObject);
  }
  if (clean.certificates !== undefined) {
    profile.certificates = clean.certificates.map(item => validateCertificatePayload(item, userId));
  }

  await profile.save();
  return profile.toJSON();
}

export async function updateAvatar(userId, { file, body = {} }) {
  const profile = await getOrCreateProfileDoc(userId);

  if (file) {
    validateUploadedFile(file, 'avatar');
    const ext = path.extname(file.originalname || '.png').toLowerCase() || '.png';
    const presigned = await uploadService.presign({
      fileName: `avatar${ext}`,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      purpose: 'avatar',
      userId: String(userId),
    });
    profile.avatarKey = presigned.fileKey;
    profile.avatarUrl = presigned.uploadUrl;
  } else if (body.avatarKey || body.avatarUrl) {
    if (body.avatarKey) {
      profile.avatarKey = validateFileKeyOwnership(body.avatarKey, 'avatar', userId);
    }
    if (body.avatarUrl) {
      profile.avatarUrl = validateSafeFileUrl(body.avatarUrl);
    }
  } else {
    throw ApiError.validationError('Provide an avatar file, avatarKey, or avatarUrl.', [
      { field: 'avatar', message: 'Avatar file or URL is required' },
    ]);
  }

  await profile.save();
  return profile.toJSON();
}

function normalizeSectionItem(section, item, userId) {
  if (section === 'certificates') {
    return validateCertificatePayload(item, userId);
  }
  return sanitizeObject(item);
}

export async function addSectionItem(userId, section, item) {
  const profile = await getOrCreateProfileDoc(userId);
  const prepared = normalizeSectionItem(section, item, userId);
  profile[section].push(prepared);
  await profile.save();
  return profile[section][profile[section].length - 1].toJSON();
}

export async function updateSectionItem(userId, section, itemId, patch) {
  const profile = await getOrCreateProfileDoc(userId);
  const subdoc = profile[section].id(itemId);
  if (!subdoc) {
    throw ApiError.notFound('Profile item not found.');
  }

  const prepared = normalizeSectionItem(section, patch, userId);
  Object.assign(subdoc, prepared);

  if (section === 'experience' && subdoc.to && subdoc.from && subdoc.to < subdoc.from) {
    throw ApiError.validationError('Experience end date must be after or equal to start date.', [
      { field: 'to', message: 'Experience end date must be after or equal to start date' },
    ]);
  }

  await profile.save();
  return subdoc.toJSON();
}

export async function removeSectionItem(userId, section, itemId) {
  const profile = await getOrCreateProfileDoc(userId);
  const subdoc = profile[section].id(itemId);
  if (!subdoc) {
    throw ApiError.notFound('Profile item not found.');
  }

  subdoc.deleteOne();
  await profile.save();
  return { deleted: true, id: itemId };
}

export async function getPublicProfile(targetUserId, viewer) {
  const targetUser = await User.findById(targetUserId);
  if (!targetUser || targetUser.status !== 'approved') {
    throw ApiError.notFound('Profile not found.');
  }

  const isSelf = String(viewer.id) === String(targetUserId);
  if (targetUser.role === 'trainee' && !isSelf && viewer.role === 'trainee') {
    throw ApiError.forbidden(
      'FORBIDDEN',
      'Trainee profiles are visible only to trainers and admins.'
    );
  }
  if (targetUser.role === 'admin' && !isSelf && viewer.role !== 'admin') {
    throw ApiError.forbidden('FORBIDDEN', 'You do not have permission to view this profile.');
  }

  const profile = await Profile.findOne({ user: targetUserId });
  const baseProfile = profile
    ? profile.toJSON()
    : {
        user: String(targetUser._id),
        headline: '',
        bio: '',
        avatarUrl: null,
        location: '',
        qualifications: [],
        experience: [],
        interests: [],
        skills: [],
        certificates: [],
        completeness: 0,
      };

  // Strip internal storage keys from public payloads.
  delete baseProfile.avatarKey;
  if (Array.isArray(baseProfile.certificates)) {
    baseProfile.certificates = baseProfile.certificates.map(({ fileKey: _fk, ...rest }) => rest);
  }

  const result = {
    ...baseProfile,
    user: {
      id: targetUser.id,
      name: targetUser.name,
      role: targetUser.role,
      organization: targetUser.organization,
      designation: targetUser.designation,
    },
  };

  if (targetUser.role === 'trainer') {
    result.competencies = await competencyService.getForTrainer(targetUserId);
  }

  return result;
}

export const profilesService = {
  getMyProfile,
  replaceMyProfile,
  updateAvatar,
  addSectionItem,
  updateSectionItem,
  removeSectionItem,
  getPublicProfile,
};

export default profilesService;
