import path from 'node:path';
import { ApiError } from '../../utils/ApiError.js';

export const MAX_PROFILE_FILE_BYTES = 5 * 1024 * 1024;

const ALLOWED_BY_PURPOSE = {
  avatar: {
    mimes: new Set(['image/png', 'image/jpeg', 'image/webp']),
    exts: new Set(['.png', '.jpg', '.jpeg', '.webp']),
  },
  certificate: {
    mimes: new Set(['application/pdf', 'image/png', 'image/jpeg']),
    exts: new Set(['.pdf', '.png', '.jpg', '.jpeg']),
  },
};

export function sanitizePlainText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

export function validateSafeFileUrl(url) {
  if (!url) return undefined;
  const trimmed = String(url).trim();
  if (trimmed.startsWith('/uploads/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // Fall through to validation error
  }
  throw ApiError.validationError('Invalid file URL protocol', [
    { field: 'fileUrl', message: 'URL must use http, https, or /uploads/ path' },
  ]);
}

export function validateFileKeyOwnership(fileKey, purpose, userId) {
  if (!fileKey) return undefined;
  const key = String(fileKey).trim();
  if (key.includes('..') || key.startsWith('/')) {
    throw ApiError.forbidden('FORBIDDEN', 'Invalid file key path.');
  }

  const expectedPrefix = `${purpose}/${String(userId)}/`;
  if (!key.startsWith(expectedPrefix)) {
    throw ApiError.forbidden('FORBIDDEN', 'You do not own the referenced file key.');
  }

  const ext = path.extname(key).toLowerCase();
  const rules = ALLOWED_BY_PURPOSE[purpose];
  if (!rules || !rules.exts.has(ext)) {
    throw ApiError.unsupportedMediaType(`Unsupported file extension for ${purpose}.`);
  }

  return key;
}

function matchesMagicBytes(buffer, mime) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (mime === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

export function validateUploadedFile(file, purpose) {
  if (!file) return;
  if (file.size > MAX_PROFILE_FILE_BYTES) {
    throw ApiError.tooLarge('Profile file must be 5 MB or smaller.');
  }

  const rules = ALLOWED_BY_PURPOSE[purpose];
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!rules || !rules.mimes.has(file.mimetype) || !rules.exts.has(ext)) {
    throw ApiError.unsupportedMediaType(`Unsupported ${purpose} file type.`);
  }

  if (file.buffer && !matchesMagicBytes(file.buffer, file.mimetype)) {
    throw ApiError.unsupportedMediaType('File contents do not match declared MIME type.');
  }
}
