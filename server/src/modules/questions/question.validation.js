import { z } from 'zod';

export const createQuestionSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
  body: z
    .object({
      text: z.string().min(1).max(5000),
      imageUrl: z.string().url().optional().or(z.literal('')),
      options: z
        .array(
          z.object({
            id: z
              .string()
              .length(1)
              .regex(/^[a-f]$/),
            text: z.string().min(1).max(500).trim(),
          })
        )
        .min(2, 'At least 2 options required')
        .max(6, 'Maximum 6 options allowed'),
      correctOptionIds: z
        .array(
          z
            .string()
            .length(1)
            .regex(/^[a-f]$/)
        )
        .min(1, 'At least one correct option required'),
      marks: z.number().int().nonnegative().default(1),
      negativeMarks: z.number().int().nonnegative().default(0),
      explanation: z.string().max(5000).optional(),
      order: z.number().int().positive(),
    })
    .strict()
    .refine(data => data.correctOptionIds.every(id => data.options.some(o => o.id === id)), {
      message: 'All correctOptionIds must exist in options',
      path: ['correctOptionIds'],
    }),
};

export const updateQuestionSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid question ID') }),
  body: z
    .object({
      text: z.string().min(1).max(5000).optional(),
      imageUrl: z.string().url().optional().or(z.literal('')),
      options: z
        .array(
          z.object({
            id: z
              .string()
              .length(1)
              .regex(/^[a-f]$/),
            text: z.string().min(1).max(500).trim(),
          })
        )
        .min(2)
        .max(6)
        .optional(),
      correctOptionIds: z
        .array(
          z
            .string()
            .length(1)
            .regex(/^[a-f]$/)
        )
        .min(1)
        .optional(),
      marks: z.number().int().nonnegative().optional(),
      negativeMarks: z.number().int().nonnegative().optional(),
      explanation: z.string().max(5000).optional(),
      order: z.number().int().positive().optional(),
    })
    .strict()
    .refine(
      data => {
        if (!data.options || !data.correctOptionIds) return true;
        return data.correctOptionIds.every(id => data.options.some(o => o.id === id));
      },
      {
        message: 'All correctOptionIds must exist in options',
        path: ['correctOptionIds'],
      }
    ),
};

export const deleteQuestionSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid question ID') }),
};

export const reorderSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
  body: z
    .object({
      order: z.array(z.string().length(24)).min(1),
    })
    .strict(),
};

export const importCsvSchema = {
  params: z.object({ id: z.string().length(24, 'Invalid questionnaire ID') }),
  body: z
    .object({
      csv: z.string().min(1),
    })
    .strict(),
};
