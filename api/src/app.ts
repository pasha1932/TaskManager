import express from 'express';
import { prisma } from './shared/db.js';
import { logger } from './shared/logger.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import cookieParser from 'cookie-parser';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { requireAuth } from './middlewares/require-auth.js';
import { requireMembership } from './middlewares/require-membership.js';
import { createWorkspaceRouter, createWorkspacesRouter } from './modules/workspaces/workspaces.routes.js';
import { createAcceptRouter } from './modules/invitations/invitations.routes.js';
import { requestId } from './middlewares/request-id.js';
import { isRedisReady } from './shared/redis.js';
import { config } from './shared/config.js';
import helmet from 'helmet';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.set('trust proxy', config.TRUST_PROXY);
  
  app.use(requestId)
  app.use(express.json({limit: '100kb'}));
  app.use(cookieParser());

  app.get('/health/live', (_req, res) => {
    res.json({status: 'ok'})
  });

  app.get('/health/ready', async (_req, res) => {
    const redisStatus = !config.REDIS_URL ? 'disabled' : isRedisReady() ? 'up' : 'down';
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', db: 'up', redis: redisStatus });
    } catch (e) {
      logger.error({err: e}, 'database not ready');
      res.status(503).json({ status: 'error', db: 'down', redis: redisStatus });
    }
  });
  const apiRouter = express.Router();
  app.use("/api", apiRouter);

  apiRouter.use('/auth', createAuthRouter());
  apiRouter.use('/workspaces', requireAuth, createWorkspacesRouter())
  apiRouter.use('/workspaces/:workspaceId', requireAuth, requireMembership, createWorkspaceRouter())
  apiRouter.use('/invitations', requireAuth, createAcceptRouter())

  apiRouter.get('/debug/ip', (req, res) => {
    res.json({ ip: req.ip, xff: req.headers['x-forwarded-for'] ?? null });
  })
  app.use(notFoundHandler);
  app.use(errorHandler);


  return app;
}
