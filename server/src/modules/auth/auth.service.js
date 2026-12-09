import crypto from 'node:crypto';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../users/index.js';
import { emailService } from '../notifications/index.js';
import { RefreshToken } from './refreshToken.model.js';
import { PasswordResetToken } from './passwordResetToken.model.js';
import { EmailVerificationToken } from './emailVerificationToken.model.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyPassword,
} from './auth.utils.js';
import { blacklistAccessToken, setUserRevokedAfter } from './tokenBlacklist.js';

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000;
const ACCESS_EXPIRES_IN_SEC = 900;

const STATUS_ERROR_MAP = {
  pending: { code: 'ACCOUNT_PENDING', message: 'Your account is awaiting approval.' },
  rejected: { code: 'ACCOUNT_REJECTED', message: 'Your account registration was rejected.' },
  suspended: { code: 'ACCOUNT_SUSPENDED', message: 'Your account has been suspended.' },
};

function assertApprovedUser(user) {
  if (user.status !== 'approved') {
    const mapped = STATUS_ERROR_MAP[user.status] || {
      code: 'FORBIDDEN',
      message: 'Account is not active.',
    };
    throw ApiError.forbidden(mapped.code, mapped.message);
  }
}

async function issueSessionTokens(user, meta = {}) {
  const { token: accessToken } = signAccessToken(user);
  const rawRefreshToken = generateOpaqueToken(48);
  const family = meta.family || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  const refreshDoc = await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(rawRefreshToken),
    family,
    userAgent: meta.userAgent || undefined,
    ip: meta.ip || undefined,
    expiresAt,
  });

  return {
    accessToken,
    expiresIn: ACCESS_EXPIRES_IN_SEC,
    rawRefreshToken,
    refreshDoc,
  };
}

export async function register(dto) {
  const existing = await User.findOne({ email: dto.email }).setOptions({ includeDeleted: true });
  if (existing) {
    throw ApiError.conflict('EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const passwordHash = await hashPassword(dto.password);
  const user = await User.create({
    name: dto.name,
    email: dto.email,
    passwordHash,
    role: dto.requestedRole || 'trainee',
    requestedRole: dto.requestedRole || 'trainee',
    status: 'pending',
    organization: dto.organization,
    designation: dto.designation,
    phone: dto.phone,
  });

  await emailService.sendWelcomeEmail({ to: user.email, name: user.name });
  const rawVerificationToken = generateOpaqueToken(32);
  await EmailVerificationToken.create({
    user: user._id,
    tokenHash: hashToken(rawVerificationToken),
    expiresAt: new Date(Date.now() + VERIFY_EMAIL_TTL_MS),
  });
  await emailService.sendEmailVerificationEmail({
    to: user.email,
    name: user.name,
    verificationToken: rawVerificationToken,
  });

  return { id: user.id, status: user.status };
}

export async function login({ email, password }, meta = {}) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw ApiError.unauthorized('INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const now = new Date();
  if (user.lockUntil && user.lockUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((user.lockUntil.getTime() - now.getTime()) / 1000)
    );
    throw new ApiError(
      429,
      'RATE_LIMITED',
      'Too many failed login attempts. Please try again later.',
      {
        lockUntil: user.lockUntil.toISOString(),
        retryAfterSeconds,
      }
    );
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    const lockoutExpired = Boolean(user.lockUntil && user.lockUntil <= now);
    const updated = lockoutExpired
      ? await User.findOneAndUpdate(
          { _id: user._id },
          { $set: { failedLoginCount: 1, lockUntil: null } },
          { returnDocument: 'after' }
        )
      : await User.findOneAndUpdate(
          { _id: user._id },
          { $inc: { failedLoginCount: 1 } },
          { returnDocument: 'after' }
        );
    if (updated && updated.failedLoginCount >= MAX_FAILED_LOGINS) {
      await User.updateOne(
        { _id: user._id },
        { $set: { lockUntil: new Date(Date.now() + LOCKOUT_MS) } }
      );
    }
    throw ApiError.unauthorized('INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  assertApprovedUser(user);

  user.failedLoginCount = 0;
  user.lockUntil = null;
  user.lastLoginAt = now;
  await user.save();

  const tokens = await issueSessionTokens(user, meta);
  return {
    accessToken: tokens.accessToken,
    expiresIn: tokens.expiresIn,
    refreshToken: tokens.rawRefreshToken,
    user: user.toJSON(),
  };
}

export async function refresh(rawRefreshToken, meta = {}) {
  if (!rawRefreshToken) {
    throw ApiError.unauthorized('UNAUTHENTICATED', 'Refresh token is required.');
  }

  const tokenDoc = await RefreshToken.findOne({ tokenHash: hashToken(rawRefreshToken) });
  if (!tokenDoc) {
    throw ApiError.unauthorized('UNAUTHENTICATED', 'Invalid refresh token.');
  }

  const now = new Date();
  // Reuse detection: revoke entire token family if a rotated/revoked token is replayed.
  if (tokenDoc.revokedAt) {
    await RefreshToken.updateMany(
      { family: tokenDoc.family, revokedAt: null },
      { $set: { revokedAt: now } }
    );
    throw ApiError.unauthorized('UNAUTHENTICATED', 'Refresh token reuse detected.');
  }

  if (tokenDoc.expiresAt <= now) {
    throw ApiError.unauthorized('TOKEN_EXPIRED', 'Refresh token has expired.');
  }

  const user = await User.findById(tokenDoc.user);
  if (!user) {
    throw ApiError.unauthorized('UNAUTHENTICATED', 'User account no longer exists.');
  }

  if (user.status !== 'approved') {
    await RefreshToken.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: now } }
    );
    assertApprovedUser(user);
  }

  const rotated = await issueSessionTokens(user, { ...meta, family: tokenDoc.family });
  tokenDoc.revokedAt = now;
  tokenDoc.replacedBy = rotated.refreshDoc._id;
  await tokenDoc.save();

  return {
    accessToken: rotated.accessToken,
    expiresIn: rotated.expiresIn,
    refreshToken: rotated.rawRefreshToken,
    user: user.toJSON(),
  };
}

export async function logout({ rawRefreshToken, jti } = {}) {
  if (rawRefreshToken) {
    await RefreshToken.updateOne(
      { tokenHash: hashToken(rawRefreshToken), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
  if (jti) {
    await blacklistAccessToken(jti, ACCESS_EXPIRES_IN_SEC);
  }
  return { loggedOut: true };
}

export async function forgotPassword({ email }) {
  const user = await User.findOne({ email });
  if (user && user.status !== 'rejected') {
    const rawToken = generateOpaqueToken(32);
    await PasswordResetToken.create({
      user: user._id,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + RESET_TTL_MS),
    });
    await emailService.sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetToken: rawToken,
    });
  }
  return { sent: true };
}

export async function resetPassword({ token, password }) {
  const now = new Date();
  const resetDoc = await PasswordResetToken.findOne({
    tokenHash: hashToken(token),
    usedAt: null,
    expiresAt: { $gt: now },
  });

  if (!resetDoc) {
    throw ApiError.badRequest('Invalid or expired password reset token.');
  }

  const user = await User.findById(resetDoc.user).select('+passwordHash');
  if (!user) {
    throw ApiError.notFound('User not found.');
  }

  user.passwordHash = await hashPassword(password);
  user.failedLoginCount = 0;
  user.lockUntil = null;
  await user.save();

  resetDoc.usedAt = now;
  await resetDoc.save();

  await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: now } });
  await setUserRevokedAfter(user._id);
  return { reset: true };
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw ApiError.notFound('User not found.');
  }

  const matches = await verifyPassword(currentPassword, user.passwordHash);
  if (!matches) {
    throw ApiError.unauthorized('INVALID_CREDENTIALS', 'Current password is incorrect.');
  }

  if (currentPassword === newPassword) {
    throw ApiError.validationError('New password must differ from current password.', [
      { field: 'newPassword', message: 'New password must differ from current password.' },
    ]);
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();

  await RefreshToken.updateMany(
    { user: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  await setUserRevokedAfter(user._id);
  return { changed: true };
}

export async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found.');
  }
  return user.toJSON();
}

export async function verifyEmail({ token }) {
  const now = new Date();
  const verificationDoc = await EmailVerificationToken.findOne({
    tokenHash: hashToken(token),
    usedAt: null,
    expiresAt: { $gt: now },
  });

  if (!verificationDoc) {
    throw ApiError.badRequest('Invalid or expired email verification token.');
  }

  const user = await User.findById(verificationDoc.user);
  if (!user) {
    throw ApiError.notFound('User not found.');
  }

  user.emailVerified = true;
  await user.save();

  verificationDoc.usedAt = now;
  await verificationDoc.save();

  return { emailVerified: true };
}

export async function resendVerification(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found.');
  }
  if (user.emailVerified) {
    return { alreadyVerified: true, sent: false };
  }

  const now = new Date();
  await EmailVerificationToken.updateMany(
    { user: user._id, usedAt: null },
    { $set: { usedAt: now } }
  );

  const rawToken = generateOpaqueToken(32);
  await EmailVerificationToken.create({
    user: user._id,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + VERIFY_EMAIL_TTL_MS),
  });
  await emailService.sendEmailVerificationEmail({
    to: user.email,
    name: user.name,
    verificationToken: rawToken,
  });

  return { sent: true };
}

export const authService = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  verifyEmail,
  resendVerification,
  getMe,
};

export default authService;
