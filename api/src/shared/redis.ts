import { createClient } from 'redis';
import { config } from './config.js';
import { logger } from './logger.js';

export const redis = config.REDIS_URL
  ? createClient({
      url: config.REDIS_URL,
      disableOfflineQueue: true,
      socket: { connectTimeout: 2000 },
    })
  : null;

redis?.on('error', (err) => logger.warn({ err }, 'redis error'));

export function isRedisReady(): boolean {
  return redis?.isReady ?? false;
}

const CONNECT_WAIT_MS = 3000;


export async function connectRedis() {
  if (!redis) {
    logger.info('REDIS_URL not set, cache disabled');
    return;
  }
  try {
    await Promise.race([
      redis.connect(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('redis connect timeout')), CONNECT_WAIT_MS),
      ),
    ]);
    logger.info('redis connected');
  } catch (err) {
    logger.warn({ err }, 'redis connect failed, running without cache');
  }
}

export async function closeRedis() {
  if (redis?.isOpen) await redis.close();
}
