import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { getSafeRedirectPath } from '@/lib/redirect';

function makeRequest(path, cookies = {}) {
  const req = new NextRequest(`http://localhost:3000${path}`);
  for (const [key, value] of Object.entries(cookies)) {
    req.cookies.set(key, value);
  }
  return req;
}

describe('Next middleware UX redirects & open-redirect validation', () => {
  it('redirects unauthenticated requests to role sections to /login with next param', () => {
    const res = middleware(makeRequest('/admin/users'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/login?next=%2Fadmin%2Fusers');
  });

  it('redirects wrong role to their own dashboard', () => {
    const res = middleware(makeRequest('/admin/dashboard', { cc_auth: '1', cc_role: 'trainee' }));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/trainee/dashboard');
  });

  it('redirects authenticated user away from /login to their dashboard', () => {
    const res = middleware(makeRequest('/login', { cc_auth: '1', cc_role: 'trainer' }));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/trainer/dashboard');
  });

  it('allows public routes without auth cookies', () => {
    const res = middleware(makeRequest('/courses'));
    expect(res.status).toBe(200);
  });

  it('blocks external/protocol-relative open redirects', () => {
    expect(getSafeRedirectPath('/trainee/courses', '/')).toBe('/trainee/courses');
    expect(getSafeRedirectPath('https://evil.example', '/login')).toBe('/login');
    expect(getSafeRedirectPath('//evil.example/steal', '/login')).toBe('/login');
    expect(getSafeRedirectPath('/\\\\evil.example', '/login')).toBe('/login');
  });
});
