import { type Job, Queue, Worker } from 'bullmq';
import { invitationEmail, reminderEmail } from '../mail/templates.js';
import { sendMail } from '../mail/mailer.js';
import { logger } from '../shared/logger.js';
import { cleanupRefreshTokens } from './cleanup-refresh-tokens.js';
import { redisConnection } from './connection.js';
import type { EmailJob } from './queue.js';
import { scanDueTasks } from './scan-due-tasks.js';

export async function startWorkers(redisUrl: string) {
  const connection = redisConnection(redisUrl);

  const emailWorker = new Worker<EmailJob>(
    'email',
    async (job: Job<EmailJob>) => {
      const mail = job.data.kind === 'invitation' ? invitationEmail(job.data) : reminderEmail(job.data);
      await sendMail({ to: job.data.to, ...mail });
      logger.info({ jobId: job.id, name: job.name }, 'email sent');
    },
    { connection, concurrency: 5 },
  );

  const remindersQueue = new Queue('reminders', { connection });
  await remindersQueue.upsertJobScheduler('deadline-scan', { every: 15 * 60 * 1000 }, { name: 'scan' });
  await remindersQueue.upsertJobScheduler('refresh-token-cleanup', { pattern: '0 3 * * *' }, { name: 'cleanup-tokens' });

  const remindersWorker = new Worker(
    'reminders',
    (job) => (job.name === 'cleanup-tokens' ? cleanupRefreshTokens() : scanDueTasks()),
    { connection },
  );

  remindersWorker.on('failed', (job, err) =>
    logger.warn({ jobId: job?.id, name: job?.name, err }, 'scheduled job failed'),
  );
  remindersWorker.on('error', (err) => logger.error({ err }, 'reminders worker error'));
  emailWorker.on('failed', (job, err) =>
    logger.warn({ jobId: job?.id, name: job?.name, attempt: job?.attemptsMade, err }, 'email job failed'),
  );
  emailWorker.on('error', (err) => logger.error({ err }, 'worker error'));

  logger.info('worker started');

  return async function stop() {
    await Promise.all([emailWorker.close(), remindersWorker.close()]);
    await remindersQueue.close();
  };
}
