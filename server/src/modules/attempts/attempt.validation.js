import { z } from 'zod';

export const startAttemptSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
};

export const autosaveSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid attempt ID'),
  }),
  body: z
    .object({
      answers: z
        .array(
          z.object({
            question: z.string().length(24, 'Invalid question ID'),
            selectedOptionIds: z.array(
              z
                .string()
                .length(1)
                .regex(/^[a-f]$/)
            ),
          })
        )
        .min(1),
    })
    .strict(),
};

export const submitSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid attempt ID'),
  }),
};

export const getAttemptSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid attempt ID'),
  }),
};

export const listMyAttemptsSchema = {
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      status: z.enum(['in_progress', 'submitted', 'auto_submitted']).optional(),
      sort: z.string().default('-createdAt'),
    })
    .strict(),
};

export const listQuestionnaireAttemptsSchema = {
  params: z.object({
    id: z.string().length(24, 'Invalid questionnaire ID'),
  }),
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      status: z.enum(['in_progress', 'submitted', 'auto_submitted']).optional(),
      sort: z.string().default('createdAt'),
    })
    .strict(),
};
