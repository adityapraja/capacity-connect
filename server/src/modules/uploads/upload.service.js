// shortcut: Phase 0 stub URLs; Phase 2 Day 1 replaces with real S3/Cloudinary signed URLs
export const presign = async ({ fileName, mimeType, sizeBytes, purpose, userId }) => {
  const safeName = String(fileName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileKey = `${purpose || 'general'}/${userId || 'anon'}/${Date.now()}-${safeName}`;

  return {
    stub: true,
    uploadUrl: `https://storage.local.stub/upload/${encodeURIComponent(fileKey)}`,
    fileKey,
    mimeType,
    sizeBytes,
    expiresIn: 300,
  };
};

export const getSignedDownloadUrl = async (key, expiresIn = 300) => ({
  stub: true,
  url: `https://storage.local.stub/download/${encodeURIComponent(key)}`,
  expiresIn,
});

export const uploadService = { presign, getSignedDownloadUrl };
export default uploadService;
