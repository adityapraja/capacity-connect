import { z } from 'zod';

export const UPLOAD_PURPOSES = ['avatar', 'certificate', 'library', 'thumbnail'];

export const presignUploadSchema = {
  body: z
    .object({
      fileName: z.string().trim().min(1, 'File name is required').max(255),
      mimeType: z.string().trim().min(1, 'MIME type is required').max(120),
      sizeBytes: z.coerce.number().int().positive('File size must be greater than 0'),
      purpose: z.enum(UPLOAD_PURPOSES),
    })
    .strict(),
};
