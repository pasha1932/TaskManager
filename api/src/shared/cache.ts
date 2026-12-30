import { isRedisReady, redis } from "./redis.js";
import { logger } from "./logger.js";

// усі ключі — тут; префікс tf: відділяє TaskFlow від інших застосунків у тому ж Redis
export const cacheKeys = {
  membership: (wsId: string, userId: string) =>
    `tf:membership:${wsId}:${userId}`,
};

export async function cached<T>(
  key: string,
  ttlSec: number,
  load: () => Promise<T>,
): Promise<T> {
  if (!isRedisReady()) return load();

  try {
    const hit = await redis!.get(key);
    if (hit !== null) return JSON.parse(hit) as T;
  } catch (err) {
    logger.warn({ err, key }, "cache read failed");
    return load();
  }

  const value = await load();

  if (value !== null && value !== undefined) {
    try {
      await redis!.set(key, JSON.stringify(value), { EX: ttlSec });
    } catch (err) {
      logger.warn({ err, key }, "cache write failed");
    }
  }
  return value;
}

export async function invalidate(...keys: string[]): Promise<void> {
  if (!isRedisReady() || keys.length === 0) return;
  try {
    await redis!.del(keys);
  } catch (err) {
    logger.warn({ err, keys }, "cache invalidate failed");
  }
}
