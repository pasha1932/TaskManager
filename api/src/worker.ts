import { startWorkers } from './jobs/workers.js';
import { config } from './shared/config.js';
import { prisma } from './shared/db.js';
import { logger } from './shared/logger.js';

if (!config.REDIS_URL) {
  logger.error('REDIS_URL is required for the worker');
  process.exit(1);
}

const stopWorkers = await startWorkers(config.REDIS_URL);

async function shutdown(signal: string) {
  logger.info({ signal }, 'worker shutting down');
  await stopWorkers();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
