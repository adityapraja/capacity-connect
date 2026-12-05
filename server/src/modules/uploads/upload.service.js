import crypto from 'node:crypto';
import path from 'node:path';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const ALLOWED_UPLOAD_RULES = {
  'image/png': { extensions: ['png'], maxBytes: 5 * MB },
  'image/jpeg': { extensions: ['jpg', 'jpeg'], maxBytes: 5 * MB },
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
  avatar: new Set(['image/png', 'image/jpeg']),
  thumbnail: new Set(['image/png', 'image/jpeg']),
  certificate: new Set(['application/pdf', 'image/png', 'image/jpeg']),
  library: new Set(Object.keys(ALLOWED_UPLOAD_RULES)),
};

function hmacSha256(key, data, encoding) {
  return crypto.createHmac('sha256', key).update(data).digest(encoding);
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeS3Key(key) {
  return String(key)
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
}

export function createS3PresignedUrl({
  method = 'PUT',
  key,
  mimeType,
  expiresIn = 300,
  bucket = env.S3_BUCKET,
  region = env.S3_REGION,
  accessKey = env.S3_ACCESS_KEY,
  secretKey = env.S3_SECRET_KEY,
  now = new Date(),
}) {
  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const canonicalUri = `/${encodeS3Key(key)}`;

  const queryParams = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${accessKey}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresIn)],
    ['X-Amz-SignedHeaders', mimeType && method === 'PUT' ? 'content-type;host' : 'host'],
  ];
  queryParams.sort(([a], [b]) => a.localeCompare(b));
  const canonicalQuery = queryParams
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const signedHeaders = mimeType && method === 'PUT' ? 'content-type;host' : 'host';
  const canonicalHeaders =
    mimeType && method === 'PUT' ? `content-type:${mimeType}\nhost:${host}\n` : `host:${host}\n`;

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hmacSha256(kSigning, stringToSign, 'hex');

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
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

function hasS3Config(config = env) {
  return Boolean(
    config.S3_BUCKET && config.S3_REGION && config.S3_ACCESS_KEY && config.S3_SECRET_KEY
  );
}

export const presign = async ({ fileName, mimeType, sizeBytes, purpose = 'library', userId }) => {
  const { normalizedMime } = validateUploadMetadata({ fileName, mimeType, sizeBytes, purpose });

  const baseName = path.basename(String(fileName || 'file'));
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'file';
  const fileKey = `${purpose}/${userId || 'anon'}/${Date.now()}-${safeName}`;
  const expiresIn = 300;

  if (hasS3Config()) {
    const uploadUrl = createS3PresignedUrl({
      method: 'PUT',
      key: fileKey,
      mimeType: normalizedMime,
      expiresIn,
    });
    return {
      stub: false,
      uploadUrl,
      fileKey,
      mimeType: normalizedMime,
      sizeBytes,
      expiresIn,
    };
  }

  return {
    stub: true,
    uploadUrl: `https://storage.local.stub/upload/${encodeURIComponent(fileKey)}`,
    fileKey,
    mimeType: normalizedMime,
    sizeBytes,
    expiresIn,
  };
};

export const getSignedDownloadUrl = async (key, expiresIn = 300) => {
  if (!key) {
    throw ApiError.badRequest('File key is required');
  }

  if (hasS3Config()) {
    return {
      stub: false,
      url: createS3PresignedUrl({ method: 'GET', key, expiresIn }),
      expiresIn,
    };
  }

  return {
    stub: true,
    url: `https://storage.local.stub/download/${encodeURIComponent(key)}`,
    expiresIn,
  };
};

export const uploadService = {
  presign,
  getSignedDownloadUrl,
  validateUploadMetadata,
  createS3PresignedUrl,
};
export default uploadService;
