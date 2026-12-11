import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';

const RevalidateBodySchema = z
  .object({
    tag: z.string().trim().min(1).optional(),
    path: z
      .string()
      .trim()
      .refine(value => value.startsWith('/'), 'Path must start with /')
      .optional(),
  })
  .refine(data => Boolean(data.tag || data.path), {
    message: 'Provide at least one of tag or path to revalidate.',
  });

function getSecretFromRequest(request) {
  const headerSecret = request.headers.get('x-revalidate-secret');
  if (headerSecret) return headerSecret;
  const auth = request.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

export async function POST(request) {
  const configuredSecret = process.env.REVALIDATE_SECRET;
  if (configuredSecret) {
    const providedSecret = getSecretFromRequest(request);
    if (!providedSecret || providedSecret !== configuredSecret) {
      return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = RevalidateBodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { ok: false, error: 'Validation failed', details: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }

  const { tag, path } = parsed.data;
  if (tag) {
    revalidateTag(tag, 'max');
  }
  if (path) {
    revalidatePath(path);
  }

  return Response.json(
    {
      ok: true,
      revalidated: {
        ...(tag ? { tag } : {}),
        ...(path ? { path } : {}),
      },
      now: Date.now(),
    },
    { status: 200 }
  );
}
