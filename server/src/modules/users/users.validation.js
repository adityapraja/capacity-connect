import { z } from 'zod';
import { ROLES, USER_STATUS } from '../../constants/enums.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid user id');
const ALLOWED_SORT_FIELDS = new Set(['createdAt', 'name', 'email', 'role', 'status']);

export const idParamSchema = {
  params: z.object({ id: objectIdSchema }).strict(),
};

export const listUsersQuerySchema = {
  query: z.object({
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
    role: z.enum(ROLES).optional(),
    status: z.enum(USER_STATUS).optional(),
    q: z.string().trim().max(100).optional(),
  }),
};

export const approveUserSchema = {
  ...idParamSchema,
  body: z
    .object({
      role: z.enum(ROLES).optional(),
    })
    .strict()
    .default({}),
};

export const rejectUserSchema = {
  ...idParamSchema,
  body: z
    .object({
      reason: z.string().trim().max(500).optional(),
    })
    .strict()
    .default({}),
};

export const changeRoleSchema = {
  ...idParamSchema,
  body: z
    .object({
      role: z.enum(ROLES),
    })
    .strict(),
};

export const changeStatusSchema = {
  ...idParamSchema,
  body: z
    .object({
      status: z.enum(['approved', 'suspended']),
    })
    .strict(),
};

export const bulkApproveSchema = {
  body: z
    .object({
      ids: z.array(objectIdSchema).min(1, 'Select at least one user').max(100),
    })
    .strict(),
};
