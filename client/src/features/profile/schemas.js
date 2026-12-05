import { z } from 'zod';

export const overviewSchema = z.object({
  headline: z.string().trim().max(150).optional(),
  bio: z.string().trim().max(2000).optional(),
  location: z.string().trim().max(150).optional(),
  interestsText: z.string().trim().max(500).optional(),
});

export const qualificationSchema = z.object({
  degree: z.string().trim().min(1, 'Degree is required').max(150),
  institution: z.string().trim().min(1, 'Institution is required').max(200),
  fieldOfStudy: z.string().trim().max(150).optional(),
  year: z.union([z.coerce.number().int().min(1950).max(2100), z.literal('')]).optional(),
  grade: z.string().trim().max(50).optional(),
});

export const experienceSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(150),
    organization: z.string().trim().min(1, 'Organization is required').max(200),
    from: z.string().min(1, 'Start date is required'),
    to: z.string().optional(),
    description: z.string().trim().max(1000).optional(),
  })
  .refine(vals => !vals.to || new Date(vals.to) >= new Date(vals.from), {
    path: ['to'],
    message: 'End date must be after or equal to start date',
  });

export const skillSchema = z.object({
  name: z.string().trim().min(1, 'Skill name is required').max(100),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
});

export const certificateSchema = z.object({
  title: z.string().trim().min(1, 'Certificate title is required').max(200),
  issuer: z.string().trim().max(200).optional(),
  credentialId: z.string().trim().max(120).optional(),
  fileUrl: z.string().trim().max(500).optional(),
});
