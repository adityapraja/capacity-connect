import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid notification id');

export const notificationIdParamSchema = {
  params: z.object({ id: objectIdSchema }).strict(),
};

export const listNotificationsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    unread: z
      .enum(['true', 'false'])
      .optional()
      .transform(val => (val === undefined ? undefined : val === 'true')),
  }),
};
