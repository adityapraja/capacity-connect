import { z } from 'zod';
import { QUESTIONNAIRE_STATUS, SHOW_ANSWERS_AFTER } from '../../constants/enums.js';

export const createQuestionnaireSchema = {
  body: z
    .object({
      title: z.string().min(1).max(200).trim(),
      course: z.string().length(24, 'Invalid course ID'),
      subject: z.string().length(24, 'Invalid subject ID'),
      instructions: z.string().max(5000).optional(),
      durationMinutes: z.number().int().positive(),
      totalMarks: z.number().int().nonnegative().optional(),
      passMarks: z.number().int().nonnegative(),
      opensAt: z.string().datetime(),
      deadline: z.string().datetime(),
      maxAttempts: z.number().int().positive().default(1),
      shuffleQuestions: z.boolean().default(false),
      shuffleOptions: z.boolean().default(false),
      showAnswersAfter: z.enum(SHOW_ANSWERS_AFTER).default('never'),
    })
    .strict()
    .refine(data => new Date(data.deadline) > new Date(data.opensAt), {
      message: 'deadline must be after opensAt',
      path: ['deadline'],
    }),
};

export const updateQuestionnaireSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
  body: z
    .object({
      title: z.string().min(1).max(200).trim().optional(),
      instructions: z.string().max(5000).optional(),
      durationMinutes: z.number().int().positive().optional(),
      passMarks: z.number().int().nonnegative().optional(),
      opensAt: z.string().datetime().optional(),
      deadline: z.string().datetime().optional(),
      maxAttempts: z.number().int().positive().optional(),
      shuffleQuestions: z.boolean().optional(),
      shuffleOptions: z.boolean().optional(),
      showAnswersAfter: z.enum(SHOW_ANSWERS_AFTER).optional(),
    })
    .strict(),
};

export const statusSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
  body: z
    .object({
      status: z.enum(['published', 'closed']),
    })
    .strict(),
};

export const duplicateSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
};

export const deleteSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
};

export const listQuerySchema = {
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
      course: z.string().length(24).optional(),
      subject: z.string().length(24).optional(),
      status: z.enum(QUESTIONNAIRE_STATUS).optional(),
      sort: z.string().default('-createdAt'),
    })
    .strict(),
};

export const detailParamsSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
};
