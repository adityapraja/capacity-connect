import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid subject id');
const ALLOWED_SORT_FIELDS = new Set(['name', 'code', 'createdAt', 'isActive']);

export const idParamSchema = {
  params: z.object({ id: objectIdSchema }).strict(),
};

export const listSubjectsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z
      .string()
      .trim()
      .default('name')
      .refine(
        val =>
          val
            .split(',')
            .filter(Boolean)
            .every(part => ALLOWED_SORT_FIELDS.has(part.replace(/^-/, ''))),
        'Invalid sort field'
      ),
    isActive: z
      .enum(['true', 'false'])
      .transform(v => v === 'true')
      .optional(),
    parent: z.union([objectIdSchema, z.literal('null')]).optional(),
    q: z.string().trim().max(100).optional(),
  }),
};

export const createSubjectSchema = {
  body: z
    .object({
      name: z.string().trim().min(2, 'Subject name must be at least 2 characters').max(120),
      code: z
        .string()
        .trim()
        .min(2, 'Subject code must be at least 2 characters')
        .max(24)
        .regex(/^[A-Za-z0-9_-]+$/, 'Code can contain letters, numbers, hyphens, and underscores')
        .transform(v => v.toUpperCase()),
      description: z.string().trim().max(1000).optional(),
      parent: objectIdSchema.nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

export const updateSubjectSchema = {
  ...idParamSchema,
  body: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      code: z
        .string()
        .trim()
        .min(2)
        .max(24)
        .regex(/^[A-Za-z0-9_-]+$/, 'Code can contain letters, numbers, hyphens, and underscores')
        .transform(v => v.toUpperCase())
        .optional(),
      description: z.string().trim().max(1000).nullable().optional(),
      parent: objectIdSchema.nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};
