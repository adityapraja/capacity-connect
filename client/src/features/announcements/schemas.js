import { z } from 'zod';

export const ANNOUNCEMENT_TYPE_OPTIONS = [
  { value: 'announcement', label: 'Announcement' },
  { value: 'achievement', label: 'Achievement' },
  { value: 'new_content', label: 'New content' },
  { value: 'notification', label: 'Notification' },
];

export const announcementSchema = z
  .object({
    type: z.enum(['notification', 'announcement', 'achievement', 'new_content']),
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200),
    body: z.string().trim().max(5000).optional().default(''),
    link: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default('')
      .refine(
        val => !val || val.startsWith('/') || /^https?:\/\//i.test(val),
        'Link must start with / or https://'
      ),
    pinned: z.boolean().default(false),
    publishAt: z.string().optional().default(''),
    expiresAt: z.string().optional().default(''),
    isPublished: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.publishAt && data.expiresAt) {
      const p = new Date(data.publishAt);
      const e = new Date(data.expiresAt);
      if (!Number.isNaN(p.getTime()) && !Number.isNaN(e.getTime()) && e <= p) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiresAt'],
          message: 'Expiry date must be after publish date',
        });
      }
    }
  });
