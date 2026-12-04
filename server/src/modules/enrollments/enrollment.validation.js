import { z } from 'zod';

export const enrollSchema = {
  params: z.object({ courseId: z.string().length(24, 'Invalid course ID') }),
  body: z.object({}).strict(),
};

export const dropSchema = {
  params: z.object({ courseId: z.string().length(24, 'Invalid course ID') }),
};

export const progressSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid enrollment ID') }),
  body: z
    .object({
      progressPercent: z.number().int().min(0).max(100).optional(),
      completedResourceId: z.string().length(24).optional(),
    })
    .strict()
    .refine(d => d.progressPercent !== undefined || d.completedResourceId !== undefined, {
      message: 'Either progressPercent or completedResourceId required',
    }),
};

export const myEnrollmentsQuerySchema = {
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      status: z.enum(['enrolled', 'in_progress', 'completed', 'dropped']).optional(),
      sort: z.string().default('-createdAt'),
    })
    .strict(),
};

export const participantsQuerySchema = {
  params: z.object({ id: z.string().length(24, 'Invalid course ID') }),
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      status: z.enum(['enrolled', 'in_progress', 'completed', 'dropped']).optional(),
      sort: z.string().default('createdAt'),
    })
    .strict(),
};

export const adminEnrollmentsQuerySchema = {
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      status: z.enum(['enrolled', 'in_progress', 'completed', 'dropped']).optional(),
      course: z.string().length(24).optional(),
      trainee: z.string().length(24).optional(),
      sort: z.string().default('-createdAt'),
    })
    .strict(),
};
