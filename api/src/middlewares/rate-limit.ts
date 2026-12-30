import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { config } from '../shared/config.js';
import { TooManyRequestsError } from '../shared/errors.js';
import { logger } from '../shared/logger.js';
import { isRedisReady, redis } from '../shared/redis.js';

const skipLimit: RequestHandler = (_req, _res, next) => next();

export function createAuthLimiter(name: 'login' | 'register'): RequestHandler {
  if (!config.RATE_LIMIT_ENABLED) return skipLimit;

  const store = isRedisReady()
    ? new RedisStore({
        sendCommand: (...args: string[]) => redis!.sendCommand(args),
        prefix: `tf:rl:${name}:`,
      })
    : undefined;

  return rateLimit({
    windowMs: 60_000,
    limit: 5,
    legacyHeaders: false,
    standardHeaders: 'draft-8',
    store,
    passOnStoreError: true,
    logger,
    keyGenerator: name === 'login' ? loginKey : undefined,
    handler: (req, _res, next) => {
      logger.warn({ event: 'rate_limited', limiter: name, ip: req.ip }, 'rate limit hit');
      next(new TooManyRequestsError());
    },
  });
}

function loginKey(req: Request) {
  const ip = ipKeyGenerator(req.ip ?? '');
  const raw = (req.body as { email?: unknown } | undefined)?.email;
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return `${ip}:${email}`;
}
