import { describe, expect, it, vi, beforeEach } from 'vitest';
import { revalidatePath, revalidateTag } from 'next/cache';
import { GET as getHealth } from '../health/route.js';
import { POST as postRevalidate } from '../revalidate/route.js';

vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
}));

describe('Next.js Route Handlers (health & revalidate)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.REVALIDATE_SECRET;
  });

  it('GET /api/health responds 200 with service status', async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      ok: true,
      service: 'capacity-connect-client',
    });
    expect(typeof body.timestamp).toBe('string');
  });

  it('POST /api/revalidate checks secret, validates input, and revalidates tag & path', async () => {
    process.env.REVALIDATE_SECRET = 'top-secret';

    const unauthReq = new Request('http://localhost/api/revalidate', {
      method: 'POST',
      body: JSON.stringify({ tag: 'courses' }),
    });
    expect((await postRevalidate(unauthReq)).status).toBe(401);

    const invalidReq = new Request('http://localhost/api/revalidate', {
      method: 'POST',
      headers: { 'x-revalidate-secret': 'top-secret' },
      body: JSON.stringify({}),
    });
    expect((await postRevalidate(invalidReq)).status).toBe(400);

    const validReq = new Request('http://localhost/api/revalidate', {
      method: 'POST',
      headers: { authorization: 'Bearer top-secret' },
      body: JSON.stringify({ tag: 'courses', path: '/courses' }),
    });
    const res = await postRevalidate(validReq);
    expect(res.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('courses', 'max');
    expect(revalidatePath).toHaveBeenCalledWith('/courses');
  });
});
