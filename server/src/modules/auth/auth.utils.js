import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const DEV_FALLBACK_ACCESS_SECRET = 'dev-only-access-secret-change-in-production';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

function resolveAccessSecret(explicitSecret) {
  if (explicitSecret) return explicitSecret;
  if (process.env.JWT_ACCESS_SECRET) return process.env.JWT_ACCESS_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_ACCESS_SECRET environment variable is required in production');
  }
  return DEV_FALLBACK_ACCESS_SECRET;
}

function scryptAsync(password, salt, N, r, p) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N, r, p, maxmem: 64 * 1024 * 1024 },
      (err, dk) => {
        if (err) reject(err);
        else resolve(dk);
      }
    );
  });
}

export function isPasswordHashed(value) {
  if (!value || typeof value !== 'string') return false;
  return /^\$2[aby]\$\d{2}\$/.test(value) || /^\$scrypt\$\d+\$\d+\$\d+\$/.test(value);
}

/**
 * Hashes password via Node's native OpenSSL scrypt (libuv threadpool, non-blocking).
 */
export async function hashPassword(plainPassword) {
  if (!plainPassword || typeof plainPassword !== 'string') {
    throw new Error('Password must be a non-empty string');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(plainPassword, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return `$scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived.toString('hex')}`;
}

/**
 * Verifies scrypt ($scrypt$) and legacy bcrypt ($2a$/$2b$/$2y$) hashes.
 */
export async function verifyPassword(plainPassword, storedHash) {
  if (!plainPassword || !storedHash) return false;
  if (storedHash.startsWith('$scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 7) return false;
    const [, , nStr, rStr, pStr, salt, expectedHex] = parts;
    const derived = await scryptAsync(
      plainPassword,
      salt,
      Number(nStr),
      Number(rStr),
      Number(pStr)
    );
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  return bcrypt.compare(plainPassword, storedHash);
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
    iatMs: Date.now(),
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
