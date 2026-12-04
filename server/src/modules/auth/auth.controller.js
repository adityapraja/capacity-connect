import { ApiResponse } from '../../utils/ApiResponse.js';
import { authService } from './auth.service.js';

const REFRESH_COOKIE_NAME = 'refreshToken';
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    path: '/api/v1/auth',
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
}

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: REFRESH_MAX_AGE_MS,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, getCookieOptions());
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
  setRefreshCookie(res, result.refreshToken);
  return ApiResponse.ok(res, {
    accessToken: result.accessToken,
    expiresIn: result.expiresIn,
    user: result.user,
  });
}

export async function refresh(req, res) {
  try {
    const result = await authService.refresh(req.cookies?.[REFRESH_COOKIE_NAME], {
      userAgent: req.get('user-agent'),
      ip: req.ip,
    });
    setRefreshCookie(res, result.refreshToken);
    return ApiResponse.ok(res, {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
    });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  const data = await authService.logout({
    rawRefreshToken: req.cookies?.[REFRESH_COOKIE_NAME],
    jti: req.user?.jti,
  });
  clearRefreshCookie(res);
  return ApiResponse.ok(res, data, 'Logged out successfully.');
}

export async function forgotPassword(req, res) {
  const data = await authService.forgotPassword(req.body);
  return ApiResponse.ok(res, data, 'If the email exists, a reset link has been sent.');
}

export async function resetPassword(req, res) {
  const data = await authService.resetPassword(req.body);
  clearRefreshCookie(res);
  return ApiResponse.ok(res, data, 'Password has been reset successfully.');
}

export async function changePassword(req, res) {
  const data = await authService.changePassword(req.user.id, req.body);
  clearRefreshCookie(res);
  return ApiResponse.ok(res, data, 'Password changed successfully.');
}

export async function me(req, res) {
  const user = await authService.getMe(req.user.id);
  return ApiResponse.ok(res, user);
}

export const authController = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  me,
};

export default authController;
