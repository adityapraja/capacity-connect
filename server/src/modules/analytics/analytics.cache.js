import Redis from 'ioredis';
import logger from '../../utils/logger.js';

const CACHE_PREFIX = 'analytics:';
const memoryCache = new Map();
let redisClient = null;

function getRedisClient() {
  if (process.env.NODE_ENV === 'test' || !process.env.REDIS_URL) {
    return null;
  }
  if (!redisClient) {
    redisClient = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    redisClient.on('error', err => {
      logger.warn('Redis analytics cache fallback active', { error: err.message });
    });
  }
  return redisClient;
}

export async function getCachedValue(key) {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const client = getRedisClient();
  if (client) {
    try {
      const raw = await client.get(fullKey);
      if (raw) return JSON.parse(raw);
    } catch (err) {
      logger.warn('Redis analytics cache read failed', { key, error: err.message });
    }
  }

  const entry = memoryCache.get(fullKey);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(fullKey);
    return null;
  }
  return entry.value;
}

export async function setCachedValue(key, value, ttlSeconds = 60) {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const ttl = Math.max(1, ttlSeconds);
  const client = getRedisClient();
  if (client) {
    try {
      await client.set(fullKey, JSON.stringify(value), 'EX', ttl);
      return;
    } catch (err) {
      logger.warn('Redis analytics cache write failed', { key, error: err.message });
    }
  }
  memoryCache.set(fullKey, { value, expiresAt: Date.now() + ttl * 1000 });
}

export async function getOrSetCache(key, ttlSeconds, loader) {
  const cached = await getCachedValue(key);
  if (cached !== null) {
    return cached;
  }
  const fresh = await loader();
  await setCachedValue(key, fresh, ttlSeconds);
  return fresh;
}

export async function invalidateAnalyticsCache() {
  memoryCache.clear();
  const client = getRedisClient();
  if (client) {
    try {
      const keys = await client.keys(`${CACHE_PREFIX}*`);
      if (keys.length) {
        await client.del(...keys);
      }
    } catch (err) {
      logger.warn('Redis analytics cache invalidation failed', { error: err.message });
    }
  }
}
