import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject, createTask, createWorkspaceWith, resetDb } from '../../test/helpers.js';
import { prisma } from '../shared/db.js';
import { enqueueEmail } from './queue.js';
import { scanDueTasks } from './scan-due-tasks.js';

vi.mock('./queue.js', () => ({
  enqueueEmail: vi.fn().mockResolvedValue(undefined),
}));

const enqueue = vi.mocked(enqueueEmail);
const HOUR = 60 * 60 * 1000;
const inHours = (h: number) => new Date(Date.now() + h * HOUR);

beforeEach(async () => {
  await resetDb();
  enqueue.mockClear();
});

async function setup() {
  const ws = await createWorkspaceWith();
  const project = await createProject(ws.workspace.id);
  const task = (overrides: Parameters<typeof createTask>[3]) =>
    createTask(ws.workspace.id, project.id, ws.owner.id, {
      assigneeId: ws.member.id,
      dueDate: inHours(2),
      ...overrides,
    });
  return { ...ws, project, task };
}

describe('scanDueTasks', () => {
  it('enqueues exactly one reminder, only for the matching task', async () => {
    const { member, task } = await setup();
    const match = await task({ title: 'Match' });
    await task({ status: 'DONE' });
    await task({ assigneeId: null });
    await task({ dueDate: inHours(72) });
    await task({ reminderSentAt: new Date() });

    const result = await scanDueTasks();

    expect(result.count).toBe(1);
    expect(enqueue).toHaveBeenCalledTimes(1);
    const [job, jobId] = enqueue.mock.calls[0];
    expect(job).toMatchObject({ kind: 'deadline-reminder', to: member.email, taskTitle: 'Match' });
    expect(jobId).toBe(`reminder-${match.id}-${match.dueDate!.getTime()}`);
    expect(jobId).not.toContain(':');
  });

  it('marks the task and does not remind twice', async () => {
    const { task } = await setup();
    const match = await task({});

    await scanDueTasks();
    await scanDueTasks();

    expect(enqueue).toHaveBeenCalledTimes(1);
    const saved = await prisma.task.findUniqueOrThrow({ where: { id: match.id } });
    expect(saved.reminderSentAt).toBeInstanceOf(Date);
  });

  it('skips overdue tasks', async () => {
    const { task } = await setup();
    await task({ dueDate: inHours(-1) });

    await scanDueTasks();

    expect(enqueue).not.toHaveBeenCalled();
  });

  it('skips tasks of an archived project', async () => {
    const { workspace, owner, member } = await setup();
    const archived = await createProject(workspace.id, { name: 'Old', archivedAt: new Date() });
    await createTask(workspace.id, archived.id, owner.id, {
      assigneeId: member.id,
      dueDate: inHours(2),
    });

    await scanDueTasks();

    expect(enqueue).not.toHaveBeenCalled();
  });

  it('does not mark the task when enqueue fails, so the next scan retries', async () => {
    const { task } = await setup();
    const match = await task({});
    enqueue.mockRejectedValueOnce(new Error('redis down'));

    await expect(scanDueTasks()).rejects.toThrow('redis down');
    const saved = await prisma.task.findUniqueOrThrow({ where: { id: match.id } });
    expect(saved.reminderSentAt).toBeNull();

    await scanDueTasks();
    expect(enqueue).toHaveBeenCalledTimes(2);
  });
});
