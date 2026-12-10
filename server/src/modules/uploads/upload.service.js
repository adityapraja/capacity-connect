import crypto from 'node:crypto';
import path from 'node:path';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const ALLOWED_UPLOAD_RULES = {
  'image/png': { extensions: ['png'], maxBytes: 5 * MB },
  'image/jpeg': { extensions: ['jpg', 'jpeg'], maxBytes: 5 * MB },
  'image/webp': { extensions: ['webp'], maxBytes: 5 * MB },
  'application/pdf': { extensions: ['pdf'], maxBytes: 50 * MB },
  'application/vnd.ms-powerpoint': { extensions: ['ppt'], maxBytes: 50 * MB },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    extensions: ['pptx'],
    maxBytes: 50 * MB,
  },
  'application/msword': { extensions: ['doc'], maxBytes: 50 * MB },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extensions: ['docx'],
    maxBytes: 50 * MB,
  },
  'video/mp4': { extensions: ['mp4'], maxBytes: 1 * GB },
};

const PURPOSE_MIME_ALLOWLIST = {
  avatar: new Set(['image/png', 'image/jpeg', 'image/webp']),
  thumbnail: new Set(['image/png', 'image/jpeg', 'image/webp']),
  certificate: new Set(['application/pdf', 'image/png', 'image/jpeg']),
  library: new Set(Object.keys(ALLOWED_UPLOAD_RULES)),
};

export function resolveCloudinaryConfig(config = process.env) {
  let cloudName = config.CLOUDINARY_CLOUD_NAME || env.CLOUDINARY_CLOUD_NAME;
  let apiKey = config.CLOUDINARY_API_KEY || env.CLOUDINARY_API_KEY;
  let apiSecret = config.CLOUDINARY_API_SECRET || env.CLOUDINARY_API_SECRET;
  const cloudinaryUrl = config.CLOUDINARY_URL || env.CLOUDINARY_URL;

  if ((!cloudName || !apiKey || !apiSecret) && cloudinaryUrl) {
    try {
      const parsed = new URL(cloudinaryUrl);
      if (parsed.protocol === 'cloudinary:') {
        cloudName = cloudName || parsed.hostname;
        apiKey = apiKey || decodeURIComponent(parsed.username);
        apiSecret = apiSecret || decodeURIComponent(parsed.password);
      }
    } catch {
      // Ignore malformed CLOUDINARY_URL; caller falls back to stub when incomplete
    }
  }

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

export function getCloudinaryResourceType(mimeTypeOrKey = '') {
  const lower = String(mimeTypeOrKey).toLowerCase();
  if (lower.startsWith('image/') || /\.(png|jpe?g|webp)$/.test(lower)) {
    return 'image';
  }
  if (lower.startsWith('video/') || /\.mp4$/.test(lower)) {
    return 'video';
  }
  return 'raw';
}

export function getCloudinaryPublicId(fileKey, resourceType) {
  return resourceType === 'raw' ? fileKey : fileKey.replace(/\.[^/.]+$/, '');
}

export function createCloudinarySignature(params, apiSecret) {
  const serialized = Object.entries(params)
    .filter(([, val]) => val !== undefined && val !== null && val !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return crypto.createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
}

export function createCloudinaryUploadPayload({
  fileKey,
  mimeType,
  cloudName,
  apiKey,
  apiSecret,
  timestamp = Math.floor(Date.now() / 1000),
}) {
  const resourceType = getCloudinaryResourceType(mimeType || fileKey);
  const publicId = getCloudinaryPublicId(fileKey, resourceType);
  const signature = createCloudinarySignature({ public_id: publicId, timestamp }, apiSecret);

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    uploadMethod: 'POST',
    uploadFields: {
      api_key: apiKey,
      timestamp,
      signature,
      public_id: publicId,
    },
    publicUrl: `https://res.cloudinary.com/${cloudName}/${resourceType}/upload/${fileKey}`,
  };
}

export function validateUploadMetadata({ fileName, mimeType, sizeBytes, purpose = 'library' }) {
  const normalizedMime = String(mimeType || '')
    .trim()
    .toLowerCase();
  const rule = ALLOWED_UPLOAD_RULES[normalizedMime];
  if (!rule) {
    throw ApiError.unsupportedMediaType(`Unsupported MIME type "${mimeType}".`);
  }

  const purposeSet = PURPOSE_MIME_ALLOWLIST[purpose];
  if (purposeSet && !purposeSet.has(normalizedMime)) {
    throw ApiError.unsupportedMediaType(
      `MIME type "${normalizedMime}" is not allowed for purpose "${purpose}".`
    );
  }

  const ext = path
    .extname(String(fileName || ''))
    .replace(/^\./, '')
    .toLowerCase();
  if (!ext || !rule.extensions.includes(ext)) {
    throw ApiError.unsupportedMediaType(
      `File extension ".${ext || 'unknown'}" does not match MIME type "${normalizedMime}".`
    );
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'sizeBytes', message: 'sizeBytes must be positive' },
    ]);
  }
  if (sizeBytes > rule.maxBytes) {
    throw ApiError.tooLarge(
      `File exceeds the maximum allowed size (${Math.round(rule.maxBytes / MB)} MB) for ${normalizedMime}.`
    );
  }

  return { normalizedMime, ext };
}

function buildFileKey(fileName, purpose, userId) {
  const baseName = path.basename(String(fileName || 'file'));
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'file';
  return `${purpose}/${userId || 'anon'}/${Date.now()}-${safeName}`;
}

export const presign = async ({ fileName, mimeType, sizeBytes, purpose = 'library', userId }) => {
  const { normalizedMime } = validateUploadMetadata({ fileName, mimeType, sizeBytes, purpose });
  const fileKey = buildFileKey(fileName, purpose, userId);
  const expiresIn = 300;
  const cloudinary = resolveCloudinaryConfig();

  if (cloudinary) {
    const payload = createCloudinaryUploadPayload({
      fileKey,
      mimeType: normalizedMime,
      ...cloudinary,
    });
    return {
      stub: false,
      provider: 'cloudinary',
      ...payload,
      fileKey,
      mimeType: normalizedMime,
      sizeBytes,
      expiresIn,
    };
  }

  return {
    stub: true,
    provider: 'cloudinary',
    uploadUrl: `https://storage.local.stub/upload/${encodeURIComponent(fileKey)}`,
    fileKey,
    mimeType: normalizedMime,
    sizeBytes,
    expiresIn,
  };
};

export const uploadBuffer = async ({ buffer, fileName, mimeType, purpose = 'library', userId }) => {
  const sizeBytes = Buffer.isBuffer(buffer) ? buffer.length : 0;
  const { normalizedMime } = validateUploadMetadata({ fileName, mimeType, sizeBytes, purpose });
  const fileKey = buildFileKey(fileName, purpose, userId);
  const cloudinary = resolveCloudinaryConfig();

  if (!cloudinary) {
    return {
      stub: true,
      provider: 'cloudinary',
      fileKey,
      url: `https://storage.local.stub/download/${encodeURIComponent(fileKey)}`,
      mimeType: normalizedMime,
      sizeBytes,
    };
  }

  const payload = createCloudinaryUploadPayload({
    fileKey,
    mimeType: normalizedMime,
    ...cloudinary,
  });
  const formData = new FormData();
  for (const [k, v] of Object.entries(payload.uploadFields)) {
    formData.append(k, String(v));
  }
  formData.append('file', new Blob([buffer], { type: normalizedMime }), path.basename(fileKey));

  const response = await fetch(payload.uploadUrl, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => response.statusText);
    throw new Error(`Cloudinary upload failed (${response.status}): ${detail}`);
  }
  const uploaded = await response.json();

  return {
    stub: false,
    provider: 'cloudinary',
    fileKey,
    url: uploaded.secure_url || payload.publicUrl,
    mimeType: normalizedMime,
    sizeBytes,
  };
};

export const getSignedDownloadUrl = async (key, expiresIn = 300) => {
  if (!key) {
    throw ApiError.badRequest('File key is required');
  }

  if (/^https?:\/\//i.test(key)) {
    return {
      stub: false,
      provider: 'cloudinary',
      url: key,
      expiresIn,
    };
  }

  const cloudinary = resolveCloudinaryConfig();
  if (cloudinary) {
    const resourceType = getCloudinaryResourceType(key);
    return {
      stub: false,
      provider: 'cloudinary',
      url: `https://res.cloudinary.com/${cloudinary.cloudName}/${resourceType}/upload/${key}`,
      expiresIn,
    };
  }

  return {
    stub: true,
    provider: 'cloudinary',
    url: `https://storage.local.stub/download/${encodeURIComponent(key)}`,
    expiresIn,
  };
};

export const uploadService = {
  presign,
  uploadBuffer,
  getSignedDownloadUrl,
  validateUploadMetadata,
  resolveCloudinaryConfig,
  createCloudinarySignature,
  createCloudinaryUploadPayload,
};
export default uploadService;
