import { z } from 'zod';

const optionalPositiveInt = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform(val => {
    if (val === '' || val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isNaN(num) ? NaN : num;
  })
  .refine(val => val === null || (Number.isInteger(val) && val >= 1), {
    message: 'Capacity must be a whole number of at least 1.',
  });

const optionalNonNegativeNum = z
  .union([z.string(), z.number()])
  .optional()
  .transform(val => {
    if (val === '' || val === undefined) return undefined;
    return Number(val);
  })
  .refine(val => val === undefined || (!Number.isNaN(val) && val >= 0), {
    message: 'Duration must be 0 or greater.',
  });

export const courseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Title must be at least 3 characters.')
      .max(200, 'Title must be 200 characters or fewer.'),
    description: z
      .string()
      .trim()
      .min(1, 'Description is required.')
      .max(5000, 'Description must be 5000 characters or fewer.'),
    subject: z.string().min(1, 'Select a subject.'),
    level: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
    durationHours: optionalNonNegativeNum,
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    capacity: optionalPositiveInt,
    passPercentage: z.coerce
      .number()
      .min(0, 'Pass percentage must be 0–100.')
      .max(100, 'Pass percentage must be 0–100.')
      .default(60),
    tagsText: z.string().optional(),
    status: z.enum(['draft', 'published', 'archived']).default('draft'),
    isFeatured: z.boolean().default(false),
    trainers: z.array(z.string()).default([]),
  })
  .refine(
    data => {
      if (!data.startDate || !data.endDate) return true;
      return new Date(data.endDate) >= new Date(data.startDate);
    },
    {
      message: 'End date must be on or after the start date.',
      path: ['endDate'],
    }
  );
