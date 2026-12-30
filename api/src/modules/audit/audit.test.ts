import type { Express } from 'express';
import request from 'supertest';
import { expectError } from '../../../test/expect-error.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { createProject, createTask, createWorkspaceWith, resetDb } from '../../../test/helpers.js';
import { createApp } from '../../app.js';
import { prisma } from '../../shared/db.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type EventDto = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  data: Record<string, { from: unknown; to: unknown }> | null;
  actor: { id: string; name: string };
};
type ListBody = { data: EventDto[]; meta: { total: number } };

/** A workspace with a project and a TODO task assigned to the member (created directly, so no audit events yet). */
async function setup() {
  const ws = await createWorkspaceWith();
  const project = await createProject(ws.workspace.id);
  const task = await createTask(ws.workspace.id, project.id, ws.owner.id, { assigneeId: ws.member.id });
  const base = `/api/workspaces/${ws.workspace.id}`;
  const patch = (body: object, token = ws.member.accessToken) =>
    request(app).patch(`${base}/tasks/${task.id}`).set(auth(token)).send(body);
  const audit = async (query = '', token = ws.owner.accessToken) => {
    const res = await request(app).get(`${base}/audit${query}`).set(auth(token));
    return { status: res.status, body: res.body as ListBody };
  };
  return { ws, project, task, base, patch, audit };
}

describe('writing events', () => {
  it('records exactly one task.updated with the diff and the actor', async () => {
    const { ws, task, patch } = await setup();

    await patch({ status: 'DONE' }).expect(200);

    const events = await prisma.auditEvent.findMany();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'task.updated',
      entityType: 'task',
      entityId: task.id,
      actorId: ws.member.id,
      data: { status: { from: 'TODO', to: 'DONE' } },
    });
  });

  it('records nothing when the value does not change', async () => {
    const { task, patch } = await setup();

    await patch({ title: task.title }).expect(200);

    expect(await prisma.auditEvent.count()).toBe(0);
  });

  it('records assigneeId.to = null when the assignee is removed', async () => {
    const { ws, patch } = await setup();

    await patch({ assigneeId: null }).expect(200);

    const event = await prisma.auditEvent.findFirstOrThrow();
    expect(event.data).toEqual({ assigneeId: { from: ws.member.id, to: null } });
  });

  it('records member.removed and unassigns tasks', async () => {
    const { ws, task, base } = await setup();

    await request(app)
      .delete(`${base}/members/${ws.member.id}`)
      .set(auth(ws.admin.accessToken))
      .expect(204);

    const event = await prisma.auditEvent.findFirstOrThrow();
    expect(event).toMatchObject({
      action: 'member.removed',
      entityType: 'membership',
      actorId: ws.admin.id,
      data: { userId: ws.member.id },
    });
    const after = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(after.assigneeId).toBeNull();
  });
});

describe('task history', () => {
  it('shows the life of a task newest first; after delete only /audit has it', async () => {
    const { ws, project, base, audit } = await setup();
    const token = ws.member.accessToken;

    const created = await request(app)
      .post(`${base}/tasks`)
      .set(auth(token))
      .send({ projectId: project.id, title: 'Login page' })
      .expect(201);
    const taskId = (created.body as { data: { id: string } }).data.id;
    await request(app).patch(`${base}/tasks/${taskId}`).set(auth(token)).send({ status: 'DONE' }).expect(200);

    const history = await request(app).get(`${base}/tasks/${taskId}/history`).set(auth(token));
    expect(history.status).toBe(200);
    expect((history.body as ListBody).data.map((e) => e.action)).toEqual(['task.updated', 'task.created']);

    await request(app).delete(`${base}/tasks/${taskId}`).set(auth(token)).expect(204);

    // the task is gone, so its history URL is 404 like any other URL of a deleted task…
    const afterDelete = await request(app).get(`${base}/tasks/${taskId}/history`).set(auth(token));
    expectError(afterDelete, 404, 'TASK_NOT_FOUND');

    // …but the owner still sees all three events, including who deleted it, in the workspace log
    const log = await audit('?entityType=task');
    const ofTask = log.body.data.filter((e) => e.entityId === taskId);
    expect(ofTask.map((e) => e.action)).toEqual(['task.deleted', 'task.updated', 'task.created']);
    expect(ofTask[0]).toMatchObject({
      actor: { id: ws.member.id },
      data: { title: 'Login page' },
    });
  });
});

describe('GET /audit', () => {
  it('returns 403 for a member and 200 for an admin', async () => {
    const { ws, audit } = await setup();

    expect((await audit('', ws.member.accessToken)).status).toBe(403);
    expect((await audit('', ws.admin.accessToken)).status).toBe(200);
  });

  it('filters by action', async () => {
    const { ws, patch, base, audit } = await setup();
    await patch({ status: 'DONE' }).expect(200);
    await request(app)
      .delete(`${base}/members/${ws.member.id}`)
      .set(auth(ws.admin.accessToken))
      .expect(204);

    const { status, body } = await audit('?action=task.updated');

    expect(status).toBe(200);
    expect(body.data.map((e) => e.action)).toEqual(['task.updated']);
    expect(body.meta.total).toBe(1);
  });

  it('returns 400 for an unknown action', async () => {
    const { audit } = await setup();

    expect((await audit('?action=task.exploded')).status).toBe(400);
  });

  it('never shows events of workspace B in the log of A', async () => {
    const a = await setup();
    const b = await setup();
    // the owner of A is also the owner of B, and both workspaces have similar events
    await prisma.membership.create({
      data: { userId: a.ws.owner.id, workspaceId: b.ws.workspace.id, role: 'OWNER' },
    });
    await a.patch({ status: 'DONE' }).expect(200);
    await b.patch({ status: 'DONE' }).expect(200);
    await b.patch({ priority: 'HIGH' }).expect(200);

    const { body } = await a.audit('?limit=100');

    expect(body.data).toHaveLength(1);
    expect(body.data[0].entityId).toBe(a.task.id);
  });
});
