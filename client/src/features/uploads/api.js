import axios from 'axios';
import api from '../../services/api.js';

export const uploadsApi = {
  presign: payload => api.post('/uploads/presign', payload).then(res => res.data),
};

export async function uploadFileWithPresign(file, purpose = 'library', onProgress) {
  const mimeType = file.type || 'application/octet-stream';
  const presignedRes = await uploadsApi.presign({
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
    purpose,
  });

  const data = presignedRes?.data || presignedRes;

  if (!data?.stub && data?.uploadUrl) {
    await axios.put(data.uploadUrl, file, {
      headers: { 'Content-Type': mimeType },
      onUploadProgress: evt => {
        if (evt.total && onProgress) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
    });
  } else {
    onProgress?.(100);
  }

  return {
    key: data.fileKey,
    url: data.uploadUrl,
    mimeType: data.mimeType || mimeType,
    sizeBytes: file.size,
    originalName: file.name,
    stub: Boolean(data.stub),
  };
}
