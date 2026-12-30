import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject, createTask, createWorkspaceWith, resetDb } from '../../../test/helpers.js';
import { createApp } from '../../app.js';
import { prisma } from '../../shared/db.js';

// Every service imports recordEvent from this module, so here it always fails.
// If the change and the event really share one transaction, the change must be rolled back too.
vi.mock('./audit.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./audit.js')>()),
  recordEvent: vi.fn().mockRejectedValue(new Error('boom')),
}));

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function setup() {
  const ws = await createWorkspaceWith();
  const project = await createProject(ws.workspace.id);
  const task = await createTask(ws.workspace.id, project.id, ws.owner.id, {
    status: 'TODO',
    assigneeId: ws.member.id,
  });
  return { ws, task, base: `/api/workspaces/${ws.workspace.id}` };
}

describe('audit atomicity', () => {
  it('rolls back the task update when the event cannot be written', async () => {
    const { ws, task, base } = await setup();

    const res = await request(app)
      .patch(`${base}/tasks/${task.id}`)
      .set(auth(ws.member.accessToken))
      .send({ status: 'DONE' });

    expect(res.status).toBe(500);
    const after = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(after.status).toBe('TODO');
    expect(await prisma.auditEvent.count()).toBe(0);
  });

  it('keeps the membership and the assignee when member.removed cannot be written', async () => {
    const { ws, task, base } = await setup();

    const res = await request(app)
      .delete(`${base}/members/${ws.member.id}`)
      .set(auth(ws.admin.accessToken));

    expect(res.status).toBe(500);
    const membership = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: ws.member.id, workspaceId: ws.workspace.id } },
    });
    expect(membership).not.toBeNull();
    const after = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(after.assigneeId).toBe(ws.member.id);
  });
});
