import { config } from '../shared/config.js';
import { prisma } from '../shared/db.js';
import { logger } from '../shared/logger.js';
import { enqueueEmail } from './queue.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const dueFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export async function scanDueTasks() {
  const now = new Date();
  const until = new Date(now.getTime() + DAY_MS);

  const tasks = await prisma.task.findMany({
    where: {
      status: { not: 'DONE' },
      assigneeId: { not: null },
      reminderSentAt: null,
      dueDate: { gt: now, lte: until },
      project: { archivedAt: null },
    },
    select: {
      id: true,
      title: true,
      dueDate: true,
      workspaceId: true,
      assignee: { select: { email: true } },
    },
    take: 500,
  });

  for (const t of tasks) {
    if (!t.assignee || !t.dueDate) continue;
    await enqueueEmail(
      {
        kind: 'deadline-reminder',
        to: t.assignee.email,
        taskTitle: t.title,
        taskUrl: `${config.WEB_URL}/w/${t.workspaceId}/tasks/${t.id}`,
        dueDate: `${dueFormat.format(t.dueDate)} UTC`,
      },
      `reminder-${t.id}-${t.dueDate.getTime()}`,
    );
    await prisma.task.update({ where: { id: t.id }, data: { reminderSentAt: now } });
  }

  logger.info({ count: tasks.length }, 'deadline scan finished');
  return { count: tasks.length };
}
