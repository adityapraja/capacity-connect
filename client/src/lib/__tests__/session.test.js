import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cookies } from 'next/headers';
import { forbidden, redirect, unauthorized } from 'next/navigation';
import { getSession, requireUser, verifyToken } from '../session.js';

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

const SECRET = 'test-secret-for-unit-tests-only-123456';

function toBase64Url(objOrBytes) {
  const bytes =
    objOrBytes instanceof Uint8Array
      ? objOrBytes
      : new TextEncoder().encode(JSON.stringify(objOrBytes));
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function signTestJwt(payload, secret = SECRET) {
  const headerSegment = toBase64Url({ alg: 'HS256', typ: 'JWT' });
  const payloadSegment = toBase64Url(payload);
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
}

function mockCookieMap(entries = {}) {
  cookies.mockResolvedValue({
    get: name => (name in entries ? { name, value: entries[name] } : undefined),
  });
}

describe('Next.js Server Session Helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_ACCESS_SECRET = SECRET;
  });

  it('verifies valid HS256 JWT tokens and rejects tampered or expired tokens', async () => {
    const validToken = await signTestJwt({
      sub: 'user-1',
      role: 'trainer',
      email: 'trainer@example.com',
      exp: Math.floor(Date.now() / 1000) + 300,
    });

    const verified = await verifyToken(validToken);
    expect(verified).toMatchObject({ sub: 'user-1', role: 'trainer' });

    const tampered = `${validToken.slice(0, -4)}zzzz`;
    expect(await verifyToken(tampered)).toBeNull();

    const expired = await signTestJwt({
      sub: 'user-1',
      role: 'trainer',
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    expect(await verifyToken(expired)).toBeNull();
  });

  it('reads JWT session cookie first and falls back to valid role hint cookies', async () => {
    const validToken = await signTestJwt({
      sub: 'admin-42',
      role: 'admin',
      name: 'Meera Admin',
      exp: Math.floor(Date.now() / 1000) + 300,
    });
    mockCookieMap({ accessToken: validToken });

    await expect(getSession()).resolves.toMatchObject({
      userId: 'admin-42',
      role: 'admin',
      source: 'jwt',
      isAuthenticated: true,
    });

    mockCookieMap({ cc_auth: '1', cc_role: 'trainee' });
    await expect(getSession()).resolves.toEqual({
      userId: null,
      role: 'trainee',
      email: null,
      name: null,
      source: 'hint',
      isAuthenticated: true,
    });
  });

  it('enforces auth interrupts and role checks in requireUser', async () => {
    mockCookieMap({});
    await requireUser({ redirectTo: '/login' });
    expect(redirect).toHaveBeenCalledWith('/login');

    await requireUser({ useInterrupt: true });
    expect(unauthorized).toHaveBeenCalled();

    mockCookieMap({ cc_auth: '1', cc_role: 'trainee' });
    await requireUser({ roles: ['admin'] });
    expect(forbidden).toHaveBeenCalled();
  });
});
