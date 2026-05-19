import { redis } from '../database/redis.js';

export async function resetRedis(): Promise<void> {
  await redis.flushdb();
}
