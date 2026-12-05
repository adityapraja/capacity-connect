import { z } from 'zod';
import { SKILL_LEVEL } from '../../constants/enums.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const userIdParamSchema = {
  params: z.object({ userId: objectIdSchema }).strict(),
};

export const itemIdParamSchema = {
  params: z.object({ itemId: objectIdSchema }).strict(),
};

const qualificationBody = z
  .object({
    degree: z.string().trim().min(1, 'Degree is required').max(150),
    institution: z.string().trim().min(1, 'Institution is required').max(200),
    fieldOfStudy: z.string().trim().max(150).optional(),
    year: z.coerce.number().int().min(1950).max(2100).optional(),
    grade: z.string().trim().max(50).optional(),
  })
  .strict();

const experienceBody = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(150),
    organization: z.string().trim().min(1, 'Organization is required').max(200),
    from: z.coerce.date(),
    to: z.union([z.coerce.date(), z.null()]).optional(),
    description: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine(data => !data.to || data.to >= data.from, {
    path: ['to'],
    message: 'Experience end date must be after or equal to start date',
  });

const experiencePatchBody = z
  .object({
    title: z.string().trim().min(1).max(150).optional(),
    organization: z.string().trim().min(1).max(200).optional(),
    from: z.coerce.date().optional(),
    to: z.union([z.coerce.date(), z.null()]).optional(),
    description: z.string().trim().max(1000).optional(),
  })
  .strict();

const skillBody = z
  .object({
    name: z.string().trim().min(1, 'Skill name is required').max(100),
    level: z.enum(SKILL_LEVEL).default('beginner'),
  })
  .strict();

const certificateBody = z
  .object({
    title: z.string().trim().min(1, 'Certificate title is required').max(200),
    issuer: z.string().trim().max(200).optional(),
    issuedOn: z.coerce.date().optional(),
    expiresOn: z.coerce.date().optional(),
    fileUrl: z.string().trim().max(500).optional(),
    fileKey: z.string().trim().max(300).optional(),
    credentialId: z.string().trim().max(120).optional(),
  })
  .strict();

export const replaceProfileSchema = {
  body: z
    .object({
      headline: z.string().trim().max(150).optional(),
      bio: z.string().trim().max(2000).optional(),
      avatarUrl: z.string().trim().max(500).optional(),
      avatarKey: z.string().trim().max(300).optional(),
      dateOfBirth: z.union([z.coerce.date(), z.null()]).optional(),
      location: z.string().trim().max(150).optional(),
      interests: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
      qualifications: z.array(qualificationBody).max(50).optional(),
      experience: z.array(experienceBody).max(50).optional(),
      skills: z.array(skillBody).max(50).optional(),
      certificates: z.array(certificateBody).max(50).optional(),
    })
    .strict(),
};

export const avatarSchema = {
  body: z
    .object({
      avatarUrl: z.string().trim().max(500).optional(),
      avatarKey: z.string().trim().max(300).optional(),
    })
    .strict(),
};

export const createQualificationSchema = { body: qualificationBody };
export const updateQualificationSchema = {
  ...itemIdParamSchema,
  body: qualificationBody.partial(),
};

export const createExperienceSchema = { body: experienceBody };
export const updateExperienceSchema = {
  ...itemIdParamSchema,
  body: experiencePatchBody,
};

export const createSkillSchema = { body: skillBody };
export const updateSkillSchema = {
  ...itemIdParamSchema,
  body: skillBody.partial(),
};

export const createCertificateSchema = { body: certificateBody };
export const updateCertificateSchema = {
  ...itemIdParamSchema,
  body: certificateBody.partial(),
};
