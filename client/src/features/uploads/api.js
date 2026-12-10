import axios from 'axios';
import api from '@/lib/apiClient';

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
  let uploadedUrl = data?.publicUrl || data?.uploadUrl;

  if (!data?.stub && data?.uploadUrl) {
    const trackProgress = evt => {
      if (evt.total && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    if (data.uploadMethod === 'POST' && data.uploadFields) {
      const formData = new FormData();
      for (const [key, value] of Object.entries(data.uploadFields)) {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      }
      formData.append('file', file);
      const uploadRes = await axios.post(data.uploadUrl, formData, {
        onUploadProgress: trackProgress,
      });
      uploadedUrl = uploadRes?.data?.secure_url || uploadedUrl;
    } else {
      await axios.put(data.uploadUrl, file, {
        headers: { 'Content-Type': mimeType },
        onUploadProgress: trackProgress,
      });
    }
  } else {
    onProgress?.(100);
  }

  return {
    key: data.fileKey,
    url: uploadedUrl,
    mimeType: data.mimeType || mimeType,
    sizeBytes: file.size,
    originalName: file.name,
    stub: Boolean(data.stub),
  };
}
