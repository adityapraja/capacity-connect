import crypto from 'node:crypto';
import { ApiError } from '../../utils/ApiError.js';
import { ApiResponse } from '../../utils/ApiResponse.js';
import { authService } from './auth.service.js';
import { generateOpaqueToken } from './auth.utils.js';

const REFRESH_COOKIE_NAME = 'refreshToken';
const CSRF_COOKIE_NAME = 'cc_csrf';
const AUTH_HINT_COOKIE_NAME = 'cc_auth';
const ROLE_HINT_COOKIE_NAME = 'cc_role';
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getCookieBaseOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    secure: isProd,
    sameSite: 'lax',
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
}

function getRefreshCookieOptions() {
  return {
    ...getCookieBaseOptions(),
    httpOnly: true,
    path: '/api/v1/auth',
  };
}

function getPublicCookieOptions() {
  return {
    ...getCookieBaseOptions(),
    httpOnly: false,
    path: '/',
  };
}

function setSessionCookies(res, refreshToken, role) {
  const csrfToken = generateOpaqueToken(16);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...getRefreshCookieOptions(),
    maxAge: REFRESH_MAX_AGE_MS,
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...getPublicCookieOptions(),
    maxAge: REFRESH_MAX_AGE_MS,
  });
  res.cookie(AUTH_HINT_COOKIE_NAME, '1', {
    ...getPublicCookieOptions(),
    maxAge: REFRESH_MAX_AGE_MS,
  });
  if (role) {
    res.cookie(ROLE_HINT_COOKIE_NAME, String(role), {
      ...getPublicCookieOptions(),
      maxAge: REFRESH_MAX_AGE_MS,
    });
  }
}

function clearSessionCookies(res) {
  const publicOpts = getPublicCookieOptions();
  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
  res.clearCookie(CSRF_COOKIE_NAME, publicOpts);
  res.clearCookie(AUTH_HINT_COOKIE_NAME, publicOpts);
  res.clearCookie(ROLE_HINT_COOKIE_NAME, publicOpts);
}

function verifyCsrfToken(req) {
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken) return false;
  const a = Buffer.from(String(cookieToken));
  const b = Buffer.from(String(headerToken));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function register(req, res) {
  const data = await authService.register(req.body);
  return ApiResponse.created(res, data, 'Registration successful. Awaiting admin approval.');
}

export async function login(req, res) {
  const result = await authService.login(req.body, {
    userAgent: req.get('user-agent'),
    ip: req.ip,
  });
  setSessionCookies(res, result.refreshToken, result.user?.role);
  return ApiResponse.ok(res, {
    accessToken: result.accessToken,
    expiresIn: result.expiresIn,
    user: result.user,
  });
}

export async function refresh(req, res) {
  if (!verifyCsrfToken(req)) {
    clearSessionCookies(res);
    throw ApiError.forbidden('FORBIDDEN', 'Invalid or missing CSRF token.');
  }

  try {
    const result = await authService.refresh(req.cookies?.[REFRESH_COOKIE_NAME], {
      userAgent: req.get('user-agent'),
      ip: req.ip,
    });
    setSessionCookies(res, result.refreshToken, result.user?.role);
    return ApiResponse.ok(res, {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
    });
  } catch (err) {
    clearSessionCookies(res);
    throw err;
  }
}

export async function logout(req, res) {
  const data = await authService.logout({
    rawRefreshToken: req.cookies?.[REFRESH_COOKIE_NAME],
    jti: req.user?.jti,
  });
  clearSessionCookies(res);
  return ApiResponse.ok(res, data, 'Logged out successfully.');
}

export async function forgotPassword(req, res) {
  const data = await authService.forgotPassword(req.body);
  return ApiResponse.ok(res, data, 'If the email exists, a reset link has been sent.');
}

export async function resetPassword(req, res) {
  const data = await authService.resetPassword(req.body);
  clearSessionCookies(res);
  return ApiResponse.ok(res, data, 'Password has been reset successfully.');
}

export async function changePassword(req, res) {
  const data = await authService.changePassword(req.user.id, req.body);
  clearSessionCookies(res);
  return ApiResponse.ok(res, data, 'Password changed successfully.');
}

export async function me(req, res) {
  const user = await authService.getMe(req.user.id);
  return ApiResponse.ok(res, user);
}

export async function verifyEmail(req, res) {
  const data = await authService.verifyEmail(req.body);
  return ApiResponse.ok(res, data, 'Email address verified successfully.');
}

export async function resendVerification(req, res) {
  const data = await authService.resendVerification(req.user.id);
  return ApiResponse.ok(
    res,
    data,
    data.alreadyVerified ? 'Email is already verified.' : 'Verification link sent.'
  );
}

export const authController = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  verifyEmail,
  resendVerification,
  me,
};

export default authController;
