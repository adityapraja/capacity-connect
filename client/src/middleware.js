import { NextResponse } from 'next/server';
import { ROLE_HOME } from '@/lib/redirect';

const PROTECTED_SECTIONS = ['trainee', 'trainer', 'admin'];
const AUTH_SHARED_PATHS = [
  '/settings',
  '/change-password',
  '/notifications',
  '/library',
  '/profile',
  '/profiles',
];

function buildRedirectUrl(req, pathname, nextPath) {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const proto = (req.headers.get('x-forwarded-proto') || req.nextUrl.protocol || 'http:').replace(
    ':',
    ''
  );
  const base = host ? `${proto}://${host}` : req.nextUrl.origin;
  const search = nextPath ? `?next=${encodeURIComponent(nextPath)}` : '';
  return new URL(`${pathname}${search}`, base);
}

export function middleware(req) {
  const { pathname } = req.nextUrl;
  const authed = req.cookies.get('cc_auth')?.value === '1';
  const role = req.cookies.get('cc_role')?.value;

  const section = PROTECTED_SECTIONS.find(
    r => pathname === `/${r}` || pathname.startsWith(`/${r}/`)
  );
  if (section) {
    if (!authed) {
      return NextResponse.redirect(buildRedirectUrl(req, '/login', pathname));
    }
    if (role && role !== section) {
      return NextResponse.redirect(buildRedirectUrl(req, ROLE_HOME[role] ?? '/'));
    }
  }

  const isSharedAuthPath = AUTH_SHARED_PATHS.some(
    p => pathname === p || pathname.startsWith(`${p}/`)
  );
  if (isSharedAuthPath && !authed) {
    return NextResponse.redirect(buildRedirectUrl(req, '/login', pathname));
  }

  if (authed && ['/login', '/signup'].includes(pathname) && ROLE_HOME[role]) {
    return NextResponse.redirect(buildRedirectUrl(req, ROLE_HOME[role]));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next|api|favicon.ico|.*\\..*).*)'],
};
