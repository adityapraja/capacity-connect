import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const BCRYPT_ROUNDS = 12;
const DEV_FALLBACK_ACCESS_SECRET = 'dev-only-access-secret-change-in-production';

function resolveAccessSecret(explicitSecret) {
  if (explicitSecret) return explicitSecret;
  if (process.env.JWT_ACCESS_SECRET) return process.env.JWT_ACCESS_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_ACCESS_SECRET environment variable is required in production');
  }
  return DEV_FALLBACK_ACCESS_SECRET;
}

export async function hashPassword(plainPassword, rounds = BCRYPT_ROUNDS) {
  if (!plainPassword || typeof plainPassword !== 'string') {
    throw new Error('Password must be a non-empty string');
  }
  return bcrypt.hash(plainPassword, rounds);
}

export async function verifyPassword(plainPassword, passwordHash) {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
}

export function hashToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    throw new Error('Token must be a non-empty string');
  }
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function signAccessToken(
  user,
  { secret, expiresIn = process.env.ACCESS_TOKEN_TTL || '15m' } = {}
) {
  const jti = crypto.randomUUID();
  const payload = {
    sub: String(user.id || user._id),
    role: user.role,
    status: user.status,
    jti,
  };
  const token = jwt.sign(payload, resolveAccessSecret(secret), {
    expiresIn,
    algorithm: 'HS256',
  });
  return { token, jti, expiresIn };
}

export function verifyAccessToken(token, { secret } = {}) {
  return jwt.verify(token, resolveAccessSecret(secret), {
    algorithms: ['HS256'],
  });
}
