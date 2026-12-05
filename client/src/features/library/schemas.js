import { z } from 'zod';

export const LIBRARY_TYPE_OPTIONS = [
  { value: 'document', label: 'Document (PDF / DOC)' },
  { value: 'presentation', label: 'Presentation (PPT / PPTX)' },
  { value: 'video', label: 'Video (MP4 / Link)' },
  { value: 'link', label: 'External Link' },
];

export const VISIBILITY_OPTIONS = [
  { value: 'enrolled', label: 'Enrolled trainees only' },
  { value: 'all_trainees', label: 'All trainees' },
];

export const libraryItemSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200),
    description: z.string().trim().max(2000).optional().default(''),
    type: z.enum(['video', 'presentation', 'document', 'link']),
    subject: z.string().min(1, 'Subject is required'),
    course: z.string().optional().default(''),
    visibility: z.enum(['enrolled', 'all_trainees']).default('enrolled'),
    sourceMode: z.enum(['upload', 'external']).default('upload'),
    externalUrl: z.string().trim().optional().default(''),
    tagsText: z.string().trim().max(400).optional().default(''),
    isFeatured: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.sourceMode === 'external' || data.type === 'link') {
      if (!/^https?:\/\/.+/i.test(data.externalUrl || '')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['externalUrl'],
          message: 'Enter a valid http:// or https:// URL',
        });
      }
    }
  });
