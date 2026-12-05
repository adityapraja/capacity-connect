import { z } from 'zod';
import { LIBRARY_TYPE, LIBRARY_VISIBILITY } from '../../constants/enums.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const ALLOWED_SORT_FIELDS = new Set(['createdAt', 'title', 'views', 'downloads']);

const safeUrlSchema = z
  .string()
  .trim()
  .url('URL must be a valid http or https URL')
  .refine(val => /^https?:\/\//i.test(val), 'Only http and https URLs are allowed');

const fileMetaSchema = z
  .object({
    key: z.string().trim().min(1).max(500).optional(),
    url: safeUrlSchema.optional(),
    mimeType: z.string().trim().max(120).optional(),
    sizeBytes: z.coerce.number().int().nonnegative().optional(),
    durationSec: z.coerce.number().nonnegative().optional(),
    originalName: z.string().trim().max(255).optional(),
  })
  .strict();

export const listLibraryItemsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z
      .string()
      .trim()
      .default('-createdAt')
      .refine(
        val =>
          val
            .split(',')
            .filter(Boolean)
            .every(part => ALLOWED_SORT_FIELDS.has(part.replace(/^-/, ''))),
        'Invalid sort field'
      ),
    type: z.enum(LIBRARY_TYPE).optional(),
    subject: objectIdSchema.optional(),
    course: objectIdSchema.optional(),
    uploadedBy: objectIdSchema.optional(),
    tag: z.string().trim().max(60).optional(),
    q: z.string().trim().max(100).optional(),
  }),
};

export const createLibraryItemSchema = {
  body: z
    .object({
      title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200),
      description: z.string().trim().max(2000).optional(),
      type: z.enum(LIBRARY_TYPE),
      subject: objectIdSchema,
      course: objectIdSchema.nullable().optional(),
      file: fileMetaSchema.optional(),
      fileKey: z.string().trim().min(1).max(500).optional(),
      externalUrl: safeUrlSchema.optional(),
      thumbnailUrl: safeUrlSchema.optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
      visibility: z.enum(LIBRARY_VISIBILITY).default('enrolled'),
    })
    .strict()
    .superRefine((data, ctx) => {
      const hasFile = Boolean(data.file?.key || data.file?.url || data.fileKey);
      const hasExternal = Boolean(data.externalUrl);
      if (hasFile === hasExternal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [hasFile ? 'externalUrl' : 'file'],
          message: 'Provide either an uploaded file or an external URL, not both.',
        });
      }
      if (data.type === 'link' && !hasExternal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['externalUrl'],
          message: 'Link resources require an external URL.',
        });
      }
    }),
};
