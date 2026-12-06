import { z } from 'zod';
import { FEEDBACK_TARGET } from '../../constants/enums.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');
const ALLOWED_SORT_FIELDS = new Set(['createdAt', 'updatedAt', 'rating']);

const booleanQuerySchema = z.preprocess(val => {
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return undefined;
}, z.boolean().optional());

export const idParamSchema = {
  params: z.object({ id: objectIdSchema }).strict(),
};

export const createFeedbackSchema = {
  body: z
    .object({
      targetType: z.enum(FEEDBACK_TARGET),
      targetId: objectIdSchema,
      course: objectIdSchema.optional(),
      rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5').max(5),
      comment: z.string().trim().max(1000, 'Comment cannot exceed 1000 characters').optional(),
      isAnonymous: z.boolean().default(false),
    })
    .strict(),
};

export const listFeedbackQuerySchema = {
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
    targetType: z.enum(FEEDBACK_TARGET).optional(),
    targetId: objectIdSchema.optional(),
    course: objectIdSchema.optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    isHidden: booleanQuerySchema,
    includeHidden: booleanQuerySchema,
  }),
};

export const feedbackSummaryQuerySchema = {
  query: z.object({
    targetType: z.enum(FEEDBACK_TARGET).optional(),
    targetId: objectIdSchema.optional(),
    course: objectIdSchema.optional(),
  }),
};

export const updateFeedbackSchema = {
  ...idParamSchema,
  body: z
    .object({
      rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5').max(5).optional(),
      comment: z
        .string()
        .trim()
        .max(1000, 'Comment cannot exceed 1000 characters')
        .nullable()
        .optional(),
      isAnonymous: z.boolean().optional(),
      isHidden: z.boolean().optional(),
    })
    .strict()
    .refine(data => Object.keys(data).length > 0, 'At least one field must be provided for update'),
};
