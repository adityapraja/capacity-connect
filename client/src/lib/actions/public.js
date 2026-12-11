'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { PUBLIC_CACHE_TAGS, verifyCertificateByCode } from '@/lib/data/public';
import { requireUser } from '@/lib/session';

const VerifyCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, 'Please enter a valid verification code (at least 6 characters).')
    .max(64, 'Verification code is too long.'),
});

const SearchCatalogSchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  subject: z.string().trim().max(64).optional().default(''),
  level: z.enum(['', 'beginner', 'intermediate', 'advanced']).optional().default(''),
});

export async function verifyCertificateAction(_prevState, formData) {
  const parsed = VerifyCodeSchema.safeParse({
    code: formData?.get?.('code') ?? '',
  });

  if (!parsed.success) {
    return {
      ok: false,
      code: '',
      result: null,
      error: 'Validation failed',
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const normalizedCode = parsed.data.code.toUpperCase();
  const res = await verifyCertificateByCode(normalizedCode);

  if (!res.ok) {
    return {
      ok: false,
      code: normalizedCode,
      result: null,
      error: res.payload?.error?.message || 'Unable to verify certificate right now.',
      fieldErrors: {},
    };
  }

  return {
    ok: true,
    code: normalizedCode,
    result: res.data || null,
    error: null,
    fieldErrors: {},
  };
}

export async function searchCoursesAction(_prevState, formData) {
  const parsed = SearchCatalogSchema.safeParse({
    q: formData?.get?.('q') ?? '',
    subject: formData?.get?.('subject') ?? '',
    level: formData?.get?.('level') ?? '',
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: 'Invalid search filters',
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const params = new URLSearchParams();
  if (parsed.data.q) params.set('q', parsed.data.q);
  if (parsed.data.subject) params.set('subject', parsed.data.subject);
  if (parsed.data.level) params.set('level', parsed.data.level);
  const qs = params.toString();

  redirect(qs ? `/courses?${qs}` : '/courses');
}

export async function revalidateCatalogAction(courseId) {
  await requireUser({ roles: ['admin', 'trainer'] });

  updateTag(PUBLIC_CACHE_TAGS.home);
  updateTag(PUBLIC_CACHE_TAGS.courses);
  if (courseId) {
    updateTag(PUBLIC_CACHE_TAGS.course(courseId));
  }
  revalidatePath('/');
  revalidatePath('/courses');

  return { ok: true };
}
