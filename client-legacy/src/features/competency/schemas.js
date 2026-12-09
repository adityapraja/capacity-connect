import { z } from 'zod';

export const competencySchema = z.object({
  subject: z.string().min(1, 'Subject is required'),
  proficiency: z.coerce
    .number()
    .int('Proficiency must be a whole number')
    .min(1, 'Minimum proficiency is 1')
    .max(5, 'Maximum proficiency is 5'),
  yearsOfExperience: z.coerce
    .number()
    .min(0, 'Experience cannot be negative')
    .max(70, 'Enter 70 years or fewer')
    .default(0),
  certificationsText: z.string().trim().max(1000).optional().default(''),
  evidenceUrlsText: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .default('')
    .refine(val => {
      if (!val) return true;
      return val
        .split(/[\n,]/)
        .map(s => s.trim())
        .filter(Boolean)
        .every(url => /^https?:\/\/.+/i.test(url));
    }, 'All evidence URLs must start with http:// or https://'),
  notes: z.string().trim().max(1000).optional().default(''),
});
