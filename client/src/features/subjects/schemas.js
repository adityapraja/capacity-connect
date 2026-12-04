import { z } from 'zod';

export const subjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Subject name must be at least 2 characters.')
    .max(120, 'Subject name must be 120 characters or fewer.'),
  code: z
    .string()
    .trim()
    .min(2, 'Subject code must be at least 2 characters.')
    .max(24, 'Subject code must be 24 characters or fewer.')
    .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, hyphens, or underscores only.')
    .transform(val => val.toUpperCase()),
  description: z
    .string()
    .trim()
    .max(1000, 'Description must be 1000 characters or fewer.')
    .optional(),
  parent: z.string().optional(),
});
