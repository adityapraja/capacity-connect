import { z } from 'zod';

export const FEEDBACK_TARGET_OPTIONS = [
  { value: 'course', label: 'Course' },
  { value: 'trainer', label: 'Trainer' },
  { value: 'content', label: 'Library Content' },
];

export const RATING_FILTER_OPTIONS = [
  { value: '5', label: '5 Stars' },
  { value: '4', label: '4 Stars' },
  { value: '3', label: '3 Stars' },
  { value: '2', label: '2 Stars' },
  { value: '1', label: '1 Star' },
];

export const feedbackSchema = z.object({
  targetType: z.enum(['course', 'trainer', 'content']),
  targetId: z.string().min(1, 'Select a course, trainer, or resource to review.'),
  rating: z.coerce
    .number()
    .int('Select a star rating between 1 and 5.')
    .min(1, 'Select at least 1 star.')
    .max(5, 'Rating cannot exceed 5 stars.'),
  comment: z.string().trim().max(1000, 'Comment must be 1000 characters or fewer.').optional(),
  isAnonymous: z.boolean().default(false),
});
