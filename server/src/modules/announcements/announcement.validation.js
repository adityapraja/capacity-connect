import { z } from 'zod';
import { ANNOUNCE_TYPE } from '../../constants/enums.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');
const ALLOWED_SORT_FIELDS = new Set(['publishAt', 'createdAt', 'pinned', 'title']);

const safeUrlSchema = z
  .string()
  .trim()
  .url('URL must be a valid http or https URL')
  .refine(val => /^https?:\/\//i.test(val), 'Only http and https URLs are allowed');

const safeLinkSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    val => /^https?:\/\//i.test(val) || val.startsWith('/'),
    'Link must start with / or https://'
  );

export const idParamSchema = {
  params: z.object({ id: objectIdSchema }).strict(),
};

export const listAnnouncementsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z
      .string()
      .trim()
      .default('-pinned,-publishAt')
      .refine(
        val =>
          val
            .split(',')
            .filter(Boolean)
            .every(part => ALLOWED_SORT_FIELDS.has(part.replace(/^-/, ''))),
        'Invalid sort field'
      ),
    type: z.enum(ANNOUNCE_TYPE).optional(),
    pinned: z
      .union([z.boolean(), z.enum(['true', 'false']).transform(v => v === 'true')])
      .optional(),
    includeScheduled: z
      .union([z.boolean(), z.enum(['true', 'false']).transform(v => v === 'true')])
      .optional(),
    q: z.string().trim().max(100).optional(),
  }),
};

const baseFields = {
  type: z.enum(ANNOUNCE_TYPE),
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200),
  body: z.string().trim().max(5000).optional(),
  imageUrl: safeUrlSchema.nullable().optional(),
  link: safeLinkSchema.nullable().optional(),
  refModel: z.enum(['Course', 'LibraryItem']).nullable().optional(),
  refId: objectIdSchema.nullable().optional(),
  pinned: z.boolean().default(false),
  publishAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  isPublished: z.boolean().optional(),
};

export const createAnnouncementSchema = {
  body: z
    .object(baseFields)
    .strict()
    .superRefine((data, ctx) => {
      if (Boolean(data.refModel) !== Boolean(data.refId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['refId'],
          message: 'refModel and refId must be provided together.',
        });
      }
      const effectivePublishAt = data.publishAt || new Date();
      if (data.expiresAt && data.expiresAt <= effectivePublishAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiresAt'],
          message: 'expiresAt must be after publishAt',
        });
      }
    }),
};

export const updateAnnouncementSchema = {
  ...idParamSchema,
  body: z
    .object({
      type: baseFields.type.optional(),
      title: baseFields.title.optional(),
      body: z.string().trim().max(5000).nullable().optional(),
      imageUrl: baseFields.imageUrl,
      link: baseFields.link,
      refModel: baseFields.refModel,
      refId: baseFields.refId,
      pinned: z.boolean().optional(),
      publishAt: baseFields.publishAt,
      expiresAt: baseFields.expiresAt,
      isPublished: baseFields.isPublished,
    })
    .strict()
    .refine(data => Object.keys(data).length > 0, 'At least one field must be provided for update'),
};
