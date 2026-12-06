import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

const dateStringSchema = z
  .string()
  .trim()
  .refine(val => !Number.isNaN(Date.parse(val)), 'Invalid date format');

function validateRange(data, ctx) {
  if (data.from && data.to && new Date(data.from) > new Date(data.to)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['to'],
      message: '`to` date must be on or after `from` date.',
    });
  }
}

export const dateRangeQuerySchema = {
  query: z
    .object({
      from: dateStringSchema.optional(),
      to: dateStringSchema.optional(),
    })
    .superRefine(validateRange),
};

export const timeSeriesQuerySchema = {
  query: z
    .object({
      from: dateStringSchema.optional(),
      to: dateStringSchema.optional(),
      groupBy: z.enum(['day', 'week', 'month']).default('week'),
    })
    .superRefine(validateRange),
};

export const assessmentsQuerySchema = {
  query: z
    .object({
      from: dateStringSchema.optional(),
      to: dateStringSchema.optional(),
      subject: objectIdSchema.optional(),
      course: objectIdSchema.optional(),
    })
    .superRefine(validateRange),
};

export const exportReportSchema = {
  params: z
    .object({
      type: z.enum(['enrollments', 'assessments', 'certifications', 'users']),
    })
    .strict(),
  query: z
    .object({
      format: z.enum(['csv', 'pdf']).default('csv'),
      from: dateStringSchema.optional(),
      to: dateStringSchema.optional(),
    })
    .superRefine(validateRange),
};
