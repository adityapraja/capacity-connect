import { z } from 'zod';

export const issueCertificateSchema = {
  body: z
    .object({
      enrollmentId: z.string().length(24, 'Invalid enrollment ID'),
    })
    .strict(),
};

export const certificateParamsSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid certificate ID'),
  }),
};

export const verifyCertificateSchema = {
  params: z.object({
    code: z.string().min(1, 'Verification code is required'),
  }),
};

export const revokeCertificateSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid certificate ID'),
  }),
  body: z
    .object({
      reason: z.string().min(1, 'Revocation reason is required').max(500),
    })
    .strict(),
};

export const listMineQuerySchema = {
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
    })
    .strict(),
};

export const listAllCertificatesQuerySchema = {
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      course: z.string().length(24).optional(),
      trainee: z.string().length(24).optional(),
      revoked: z.enum(['true', 'false']).optional(),
    })
    .strict(),
};

export const questionnaireParamsSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
};

export const importQuestionsSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
  body: z
    .object({
      csv: z.string().min(1, 'CSV text is required'),
    })
    .strict(),
};
