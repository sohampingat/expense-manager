import { Redis } from 'ioredis';
import { getConfig } from '../config/app-config.js';

const globalForRedis = globalThis as unknown as { redis?: Redis };

function createRedisClient() {
  const config = getConfig();

  return new Redis(config.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableAutoPipelining: true
  });
}

export const redis = globalForRedis.redis ?? createRedisClient();

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redis = redis;
}
