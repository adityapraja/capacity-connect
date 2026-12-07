import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const ALLOWED_SORT_FIELDS = new Set(['proficiency', 'yearsOfExperience', 'verified', 'createdAt']);

const safeUrlSchema = z
  .string()
  .trim()
  .url('Evidence URL must be a valid URL')
  .refine(val => /^https?:\/\//i.test(val), 'Only http and https URLs are allowed');

export const competencyIdParamSchema = {
  params: z.object({ id: objectIdSchema }).strict(),
};

export const listCompetenciesQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z
      .string()
      .trim()
      .default('-proficiency')
      .refine(
        val =>
          val
            .split(',')
            .filter(Boolean)
            .every(part => ALLOWED_SORT_FIELDS.has(part.replace(/^-/, ''))),
        'Invalid sort field'
      ),
    trainer: objectIdSchema.optional(),
    subject: objectIdSchema.optional(),
    verified: z
      .enum(['true', 'false'])
      .transform(v => v === 'true')
      .optional(),
  }),
};

export const createCompetencySchema = {
  body: z
    .object({
      trainer: objectIdSchema.optional(),
      subject: objectIdSchema,
      proficiency: z.coerce.number().int().min(1).max(5),
      yearsOfExperience: z.coerce.number().min(0).max(70).default(0),
      certifications: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
      evidenceUrls: z.array(safeUrlSchema).max(10).default([]),
      notes: z.string().trim().max(1000).optional(),
    })
    .strict(),
};

export const updateCompetencySchema = {
  ...competencyIdParamSchema,
  body: z
    .object({
      proficiency: z.coerce.number().int().min(1).max(5).optional(),
      yearsOfExperience: z.coerce.number().min(0).max(70).optional(),
      certifications: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
      evidenceUrls: z.array(safeUrlSchema).max(10).optional(),
      notes: z.string().trim().max(1000).nullable().optional(),
    })
    .strict(),
};

export const verifyCompetencySchema = {
  ...competencyIdParamSchema,
  body: z
    .object({
      verified: z.boolean().default(true),
      notes: z.string().trim().max(1000).nullable().optional(),
    })
    .strict(),
};

export const matchCompetencyQuerySchema = {
  query: z.object({
    subject: objectIdSchema,
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
};

export const matrixCompetencyQuerySchema = {
  query: z.object({
    includeInactive: z
      .enum(['true', 'false'])
      .transform(v => v === 'true')
      .optional(),
  }),
};

export const recommendationsQuerySchema = {
  query: z.object({
    limit: z.coerce.number().int().min(1).max(24).default(6),
  }),
};
