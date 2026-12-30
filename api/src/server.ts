import { createApp } from './app.js';
import { closeEmailQueue } from './jobs/queue.js';
import { startWorkers } from './jobs/workers.js';
import { config } from './shared/config.js';
import { prisma } from './shared/db.js';
import { logger } from './shared/logger.js';
import { closeRedis, connectRedis } from './shared/redis.js';

await connectRedis();

const stopWorkers =
  config.RUN_WORKER_IN_API && config.REDIS_URL ? await startWorkers(config.REDIS_URL) : null;

const server = createApp().listen(config.PORT, () => {
  logger.info({ port: config.PORT, workerInProcess: stopWorkers !== null }, 'listening ...');
});

async function shutdown(err?: Error) {
  await stopWorkers?.();
  await closeEmailQueue();
  await prisma.$disconnect();
  await closeRedis();
  if (err) {
    logger.error(err, 'error during shutdown');
    process.exit(1);
  }
  process.exit(0);
}

process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down');
  server.close((err) => void shutdown(err));
});
