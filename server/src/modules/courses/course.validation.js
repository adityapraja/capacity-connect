import { z } from 'zod';
import { COURSE_LEVEL, COURSE_STATUS, ENROLL_STATUS } from '../../constants/enums.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');
const booleanQuerySchema = z.preprocess(val => {
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return undefined;
}, z.boolean().optional());

const ALLOWED_SORT_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'title',
  'startDate',
  'endDate',
  'durationHours',
  'enrolledCount',
  'avgRating',
  'level',
  'status',
]);

export const idParamSchema = {
  params: z.object({ id: objectIdSchema }).strict(),
};

export const publicIdOrSlugParamSchema = {
  params: z.object({ idOrSlug: z.string().trim().min(1).max(200) }).strict(),
};

const baseCatalogQueryShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .string()
    .trim()
    .default('-createdAt')
    .refine(
      val =>
        val
          .split(',')
          .filter(Boolean)
          .every(part => ALLOWED_SORT_FIELDS.has(part.replace(/^-/, ''))),
      'Invalid sort field'
    ),
  subject: objectIdSchema.optional(),
  level: z.enum(COURSE_LEVEL).optional(),
  trainer: objectIdSchema.optional(),
  isFeatured: booleanQuerySchema,
  q: z.string().trim().max(100).optional(),
};

export const listPublicCoursesQuerySchema = {
  query: z.object(baseCatalogQueryShape),
};

export const listCoursesQuerySchema = {
  query: z.object({
    ...baseCatalogQueryShape,
    status: z.enum(COURSE_STATUS).optional(),
    fields: z.string().trim().max(200).optional(),
  }),
};

const courseBaseFields = {
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().min(1, 'Description is required').max(5000),
  subject: objectIdSchema,
  trainers: z.array(objectIdSchema).default([]),
  thumbnailUrl: z.string().trim().url().nullable().optional(),
  thumbnailKey: z.string().trim().max(300).nullable().optional(),
  level: z.enum(COURSE_LEVEL).default('beginner'),
  durationHours: z.coerce.number().min(0).optional(),
  startDate: z.coerce.date().nullable().optional(),
  endDate: z.coerce.date().nullable().optional(),
  capacity: z.union([z.null(), z.coerce.number().int().min(1)]).optional(),
  passPercentage: z.coerce.number().min(0).max(100).default(60),
  status: z.enum(COURSE_STATUS).default('draft'),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  isFeatured: z.boolean().optional(),
};

export const createCourseSchema = {
  body: z
    .object(courseBaseFields)
    .strict()
    .refine(data => !(data.startDate && data.endDate && data.endDate < data.startDate), {
      message: 'endDate must be greater than or equal to startDate',
      path: ['endDate'],
    }),
};

export const updateCourseSchema = {
  ...idParamSchema,
  body: z
    .object({
      title: courseBaseFields.title.optional(),
      description: courseBaseFields.description.optional(),
      subject: objectIdSchema.optional(),
      trainers: z.array(objectIdSchema).optional(),
      thumbnailUrl: courseBaseFields.thumbnailUrl,
      thumbnailKey: courseBaseFields.thumbnailKey,
      level: z.enum(COURSE_LEVEL).optional(),
      durationHours: courseBaseFields.durationHours,
      startDate: courseBaseFields.startDate,
      endDate: courseBaseFields.endDate,
      capacity: courseBaseFields.capacity,
      passPercentage: z.coerce.number().min(0).max(100).optional(),
      tags: courseBaseFields.tags,
      isFeatured: z.boolean().optional(),
    })
    .strict()
    .refine(data => !(data.startDate && data.endDate && data.endDate < data.startDate), {
      message: 'endDate must be greater than or equal to startDate',
      path: ['endDate'],
    }),
};

export const changeCourseStatusSchema = {
  ...idParamSchema,
  body: z
    .object({
      status: z.enum(COURSE_STATUS),
    })
    .strict(),
};

export const assignTrainersSchema = {
  ...idParamSchema,
  body: z
    .object({
      trainerIds: z.array(objectIdSchema),
    })
    .strict(),
};

export const listParticipantsQuerySchema = {
  ...idParamSchema,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(ENROLL_STATUS).optional(),
  }),
};
