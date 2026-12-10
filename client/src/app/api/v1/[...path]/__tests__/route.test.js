import { afterEach, describe, expect, test, vi } from 'vitest';
import { GET, POST } from '../route.js';

describe('Runtime /api/v1/[...path] proxy route', () => {
  const originalInternalUrl = process.env.INTERNAL_API_URL;
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env.INTERNAL_API_URL = originalInternalUrl;
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  test('forwards request to runtime INTERNAL_API_URL and preserves multi-value Set-Cookie headers', async () => {
    process.env.INTERNAL_API_URL = 'http://api:5000/';

    const upstreamHeaders = new Headers({ 'content-type': 'application/json' });
    upstreamHeaders.append('set-cookie', 'refreshToken=abc; HttpOnly; Path=/api/v1/auth');
    upstreamHeaders.append('set-cookie', 'cc_auth=1; Path=/');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: upstreamHeaders,
      })
    );
    global.fetch = fetchMock;

    const req = new Request('http://localhost:3000/api/v1/auth/login?next=%2Ftrainee', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: 'cc_csrf=xyz',
        host: 'localhost:3000',
      },
      body: JSON.stringify({ email: 'user@example.org', password: 'Secret123!' }),
    });

    const res = await POST(req);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe('http://api:5000/api/v1/auth/login?next=%2Ftrainee');
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers.get('host')).toBeNull();
    expect(calledInit.headers.get('cookie')).toBe('cc_csrf=xyz');

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true, data: { ok: true } });
    expect(res.headers.getSetCookie()).toHaveLength(2);
  });

  test('returns 502 JSON when upstream API is unreachable', async () => {
    process.env.INTERNAL_API_URL = 'http://api:5000';
    global.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));

    const req = new Request('http://localhost:3000/api/v1/home', { method: 'GET' });
    const res = await GET(req);

    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('BAD_GATEWAY');
  });
});
