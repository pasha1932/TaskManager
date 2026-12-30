import { Queue } from 'bullmq';
import { config } from '../shared/config.js';
import { redisConnection } from './connection.js';

export type EmailJob =
  | { kind: 'invitation'; to: string; workspaceName: string; inviterName: string; token: string }
  | { kind: 'deadline-reminder'; to: string; taskTitle: string; taskUrl: string; dueDate: string };

let emailQueue: Queue<EmailJob> | null = null;

function getEmailQueue() {
  if (!config.REDIS_URL) throw new Error('REDIS_URL is required for the email queue');
  emailQueue ??= new Queue<EmailJob>('email', {
    connection: { ...redisConnection(config.REDIS_URL), enableOfflineQueue: false},
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: true,
      removeOnFail: 1000,
    },
  });
  return emailQueue;
}

export async function enqueueEmail(job: EmailJob, jobId?: string) {
  await getEmailQueue().add(job.kind, job, { jobId });
}

export async function closeEmailQueue() {
  await emailQueue?.close();
}
