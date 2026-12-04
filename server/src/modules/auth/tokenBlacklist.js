import Redis from 'ioredis';
import logger from '../../utils/logger.js';

const KEY_PREFIX = 'auth:blacklist:';
const memoryBlacklist = new Map();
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

function pruneMemory() {
  const now = Date.now();
  for (const [jti, expiresAt] of memoryBlacklist.entries()) {
    if (expiresAt <= now) memoryBlacklist.delete(jti);
  }
}

export async function blacklistAccessToken(jti, ttlSeconds = 900) {
  if (!jti) return;
  const client = getRedisClient();
  if (client) {
    try {
      await client.set(`${KEY_PREFIX}${jti}`, '1', 'EX', Math.max(1, ttlSeconds));
      return;
    } catch (err) {
      logger.warn('Redis blacklist write failed, using memory fallback', { error: err.message });
    }
  }
  memoryBlacklist.set(jti, Date.now() + Math.max(1, ttlSeconds) * 1000);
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
  pruneMemory();
  const expiresAt = memoryBlacklist.get(jti);
  return Boolean(expiresAt && expiresAt > Date.now());
}

export function clearMemoryBlacklist() {
  memoryBlacklist.clear();
}

export async function closeRedisBlacklist() {
  redisDisabled = true;
  if (redisClient) {
    await redisClient.quit().catch(() => {});
    redisClient = null;
  }
}
