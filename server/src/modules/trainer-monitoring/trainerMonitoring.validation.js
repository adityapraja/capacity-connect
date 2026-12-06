import { z } from 'zod';

export const participationQuerySchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      status: z.enum(['not_started', 'in_progress', 'submitted', 'auto_submitted']).optional(),
    })
    .strict(),
};

export const performanceParamsSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
};

export const traineeResultsQuerySchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      status: z.enum(['in_progress', 'submitted', 'auto_submitted']).optional(),
    })
    .strict(),
};

export const exportParamsSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
};
