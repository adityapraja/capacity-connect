import { cookies } from 'next/headers';
import { forbidden, redirect, unauthorized } from 'next/navigation';

const ALLOWED_ROLES = new Set(['trainee', 'trainer', 'admin']);
const encoder = new TextEncoder();

function decodeBase64Url(input) {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getSigningSecret(explicitSecret) {
  return explicitSecret || process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || '';
}

/**
 * Verifies an HS256 JWT using Web Crypto so it works cleanly in Node, Edge, and Vitest.
 */
export async function verifyToken(token, explicitSecret) {
  const secret = getSigningSecret(explicitSecret);
  if (!token || !secret || !globalThis.crypto?.subtle) {
    return null;
  }

  const parts = String(token).split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;

  try {
    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedHeader)));
    if (header?.alg !== 'HS256') {
      return null;
    }

    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const isValid = await globalThis.crypto.subtle.verify(
      'HMAC',
      key,
      decodeBase64Url(encodedSignature),
      encoder.encode(`${encodedHeader}.${encodedPayload}`)
    );
    if (!isValid) {
      return null;
    }

    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedPayload)));
    if (typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getSession() {
  const cookieStore = await cookies();

  const jwtCookie =
    cookieStore.get('accessToken')?.value ||
    cookieStore.get('cc_token')?.value ||
    cookieStore.get('token')?.value ||
    '';

  if (jwtCookie) {
    const payload = await verifyToken(jwtCookie);
    if (payload) {
      const role = ALLOWED_ROLES.has(payload.role) ? payload.role : null;
      return {
        userId: payload.sub || payload.userId || payload.id || null,
        role,
        email: payload.email || null,
        name: payload.name || null,
        source: 'jwt',
        isAuthenticated: true,
      };
    }
  }

  const hasHintAuth = cookieStore.get('cc_auth')?.value === '1';
  const hintRole = cookieStore.get('cc_role')?.value || '';
  if (hasHintAuth && ALLOWED_ROLES.has(hintRole)) {
    return {
      userId: null,
      role: hintRole,
      email: null,
      name: null,
      source: 'hint',
      isAuthenticated: true,
    };
  }

  return null;
}

export async function requireUser({ redirectTo = '/login', roles, useInterrupt = false } = {}) {
  const session = await getSession();
  if (!session) {
    if (useInterrupt) {
      unauthorized();
    }
    redirect(redirectTo);
  }

  if (Array.isArray(roles) && roles.length > 0 && !roles.includes(session.role)) {
    forbidden();
  }

  return session;
}
