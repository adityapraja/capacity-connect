import Redis from 'ioredis';
import logger from '../../utils/logger.js';

const KEY_PREFIX = 'auth:blacklist:';
const REVOKED_AFTER_PREFIX = 'auth:revoked_after:';
const DEFAULT_ACCESS_TTL_SEC = 900;
const memoryBlacklist = new Map();
const memoryRevokedAfter = new Map();
let redisClient = null;
let redisDisabled = false;

function getRedisClient() {
  if (redisDisabled || process.env.NODE_ENV === 'test' || !process.env.REDIS_URL) {
    return null;
  }
  if (!redisClient) {
    redisClient = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    redisClient.on('error', err => {
      logger.warn('Redis blacklist fallback active', { error: err.message });
    });
  }
  return redisClient;
}

function pruneMap(map) {
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    const expiresAt = typeof entry === 'number' ? entry : entry.expiresAt;
    if (expiresAt <= now) map.delete(key);
  }
}

export async function blacklistAccessToken(jti, ttlSeconds = DEFAULT_ACCESS_TTL_SEC) {
  if (!jti) return;
  const ttl = Math.max(1, ttlSeconds);
  const client = getRedisClient();
  if (client) {
    try {
      await client.set(`${KEY_PREFIX}${jti}`, '1', 'EX', ttl);
      return;
    } catch (err) {
      logger.warn('Redis blacklist write failed, using memory fallback', { error: err.message });
    }
  }
  memoryBlacklist.set(jti, Date.now() + ttl * 1000);
}

export async function isAccessTokenBlacklisted(jti) {
  if (!jti) return false;
  const client = getRedisClient();
  if (client) {
    try {
      const exists = await client.exists(`${KEY_PREFIX}${jti}`);
      if (exists === 1) return true;
    } catch {
      // Fall through to memory store
    }
  }
  pruneMap(memoryBlacklist);
  const expiresAt = memoryBlacklist.get(jti);
  return Boolean(expiresAt && expiresAt > Date.now());
}

/**
 * Invalidates all access tokens issued at or before `now` for `userId` (e.g., suspend/role change).
 */
export async function setUserRevokedAfter(userId, ttlSeconds = DEFAULT_ACCESS_TTL_SEC) {
  if (!userId) return;
  const id = String(userId);
  const revokedAtMs = Date.now();
  const ttl = Math.max(1, ttlSeconds);
  const client = getRedisClient();
  if (client) {
    try {
      await client.set(`${REVOKED_AFTER_PREFIX}${id}`, String(revokedAtMs), 'EX', ttl);
      return;
    } catch (err) {
      logger.warn('Redis revoked_after write failed, using memory fallback', {
        error: err.message,
      });
    }
  }
  memoryRevokedAfter.set(id, { revokedAtMs, expiresAt: revokedAtMs + ttl * 1000 });
}

export async function isUserTokenRevoked(userId, payload = {}) {
  if (!userId) return false;
  const issuedAtMs =
    typeof payload.iatMs === 'number'
      ? payload.iatMs
      : typeof payload.iat === 'number'
        ? payload.iat * 1000
        : null;
  if (!issuedAtMs) return false;

  const id = String(userId);
  const client = getRedisClient();
  if (client) {
    try {
      const val = await client.get(`${REVOKED_AFTER_PREFIX}${id}`);
      if (val && issuedAtMs <= Number(val)) return true;
    } catch {
      // Fall through to memory store
    }
  }
  pruneMap(memoryRevokedAfter);
  const entry = memoryRevokedAfter.get(id);
  return Boolean(entry && issuedAtMs <= entry.revokedAtMs);
}

export function clearMemoryBlacklist() {
  memoryBlacklist.clear();
  memoryRevokedAfter.clear();
}

export async function closeRedisBlacklist() {
  redisDisabled = true;
  if (redisClient) {
    await redisClient.quit().catch(() => {});
    redisClient = null;
  }
}
