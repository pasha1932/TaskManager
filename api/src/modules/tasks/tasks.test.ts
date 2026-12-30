import type { Express } from 'express';
import request from 'supertest';
import { expectError } from '../../../test/expect-error.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createOutsider,
  createProject,
  createTask,
  createWorkspaceWith,
  resetDb,
} from '../../../test/helpers.js';
import { createApp } from '../../app.js';
import { prisma } from '../../shared/db.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type Ws = Awaited<ReturnType<typeof createWorkspaceWith>>;
type TaskBody = {
  data: {
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    assignee: { id: string; name: string } | null;
  };
};
type ListBody = { data: { id: string }[] };

const tasksUrl = (ws: Ws) => `/api/workspaces/${ws.workspace.id}/tasks`;

/** A workspace with one active project. */
async function setup() {
  const ws = await createWorkspaceWith();
  const project = await createProject(ws.workspace.id, { name: 'Web' });
  return { ws, project };
}

describe('POST /tasks', () => {
  it('lets a member create a task with all fields', async () => {
    const { ws, project } = await setup();

    const res = await request(app)
      .post(tasksUrl(ws))
      .set(auth(ws.member.accessToken))
      .send({
        projectId: project.id,
        title: '  Login page  ',
        description: 'Form + validation',
        priority: 'HIGH',
        dueDate: '2026-12-31T18:00:00+02:00',
        assigneeId: ws.admin.id,
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      data: {
        projectId: project.id,
        title: 'Login page',
        status: 'TODO',
        priority: 'HIGH',
        createdById: ws.member.id,
        assignee: { id: ws.admin.id, name: ws.admin.name },
      },
    });
    // the same moment in UTC: 18:00 in +02:00 is 16:00Z
    expect((res.body as TaskBody).data.dueDate).toBe('2026-12-31T16:00:00.000Z');
  });

  it('returns 422 ASSIGNEE_NOT_A_MEMBER for an outsider as assignee', async () => {
    const { ws, project } = await setup();
    const outsider = await createOutsider();

    const res = await request(app)
      .post(tasksUrl(ws))
      .set(auth(ws.member.accessToken))
      .send({ projectId: project.id, title: 'T', assigneeId: outsider.id });

    expectError(res, 422, 'ASSIGNEE_NOT_A_MEMBER');
    expect(await prisma.task.count()).toBe(0);
  });

  it('returns 404 PROJECT_NOT_FOUND for a project of another workspace', async () => {
    const { ws } = await setup();
    const other = await setup();

    const res = await request(app)
      .post(tasksUrl(ws))
      .set(auth(ws.member.accessToken))
      .send({ projectId: other.project.id, title: 'T' });

    expectError(res, 404, 'PROJECT_NOT_FOUND');
  });

  it('returns 409 for an archived project', async () => {
    const ws = await createWorkspaceWith();
    const archived = await createProject(ws.workspace.id, { archivedAt: new Date() });

    const res = await request(app)
      .post(tasksUrl(ws))
      .set(auth(ws.member.accessToken))
      .send({ projectId: archived.id, title: 'T' });

    expectError(res, 409, 'PROJECT_ARCHIVED');
  });

  it.each([
    ['a dueDate that is not ISO 8601', { dueDate: '31.12.2026' }],
    ['createdById in the body', { createdById: '00000000-0000-4000-8000-000000000000' }],
  ])('returns 400 for %s', async (_label, extra) => {
    const { ws, project } = await setup();

    const res = await request(app)
      .post(tasksUrl(ws))
      .set(auth(ws.member.accessToken))
      .send({ projectId: project.id, title: 'T', ...extra });

    expectError(res, 400, 'VALIDATION_ERROR');
  });
});

describe('GET /tasks/:taskId', () => {
  it('returns 404 for a task of workspace B requested through workspace A', async () => {
    const a = await setup();
    const b = await setup();
    await prisma.membership.create({
      data: { userId: a.ws.owner.id, workspaceId: b.ws.workspace.id, role: 'MEMBER' },
    });
    const taskB = await createTask(b.ws.workspace.id, b.project.id, b.ws.owner.id);

    const res = await request(app)
      .get(`${tasksUrl(a.ws)}/${taskB.id}`)
      .set(auth(a.ws.owner.accessToken));

    expectError(res, 404, 'TASK_NOT_FOUND');
  });
});

describe('PATCH /tasks/:taskId', () => {
  /** A task with every optional field set, so we can see what PATCH clears or keeps. */
  async function fullTask() {
    const { ws, project } = await setup();
    const task = await createTask(ws.workspace.id, project.id, ws.member.id, {
      title: 'Original',
      description: 'Keep me',
      priority: 'HIGH',
      dueDate: new Date('2026-12-31T16:00:00Z'),
      assigneeId: ws.admin.id,
    });
    const patch = (body: object) =>
      request(app).patch(`${tasksUrl(ws)}/${task.id}`).set(auth(ws.member.accessToken)).send(body);
    return { ws, task, patch };
  }

  it('changes only the status and leaves other fields alone', async () => {
    const { ws, patch } = await fullTask();

    const res = await patch({ status: 'DONE' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: {
        status: 'DONE',
        title: 'Original',
        description: 'Keep me',
        priority: 'HIGH',
        dueDate: '2026-12-31T16:00:00.000Z',
        assignee: { id: ws.admin.id },
      },
    });
  });

  it('removes the assignee with assigneeId: null', async () => {
    const { patch } = await fullTask();

    const res = await patch({ assigneeId: null });

    expect(res.status).toBe(200);
    expect((res.body as TaskBody).data.assignee).toBeNull();
  });

  it('removes the deadline with dueDate: null', async () => {
    const { patch } = await fullTask();

    const res = await patch({ dueDate: null });

    expect(res.status).toBe(200);
    expect((res.body as TaskBody).data.dueDate).toBeNull();
  });

  it('returns 400 for an empty body', async () => {
    const { patch } = await fullTask();

    const res = await patch({});

    expect(res.status).toBe(400);
  });

  it('returns 422 for an assignee who is not a member', async () => {
    const { task, patch } = await fullTask();
    const outsider = await createOutsider();

    const res = await patch({ assigneeId: outsider.id });

    expectError(res, 422, 'ASSIGNEE_NOT_A_MEMBER');
    const after = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(after.assigneeId).not.toBe(outsider.id);
  });
});

describe('DELETE /tasks/:taskId', () => {
  it('lets a member delete their own task', async () => {
    const { ws, project } = await setup();
    const task = await createTask(ws.workspace.id, project.id, ws.member.id);

    const res = await request(app).delete(`${tasksUrl(ws)}/${task.id}`).set(auth(ws.member.accessToken));

    expect(res.status).toBe(204);
    expect(await prisma.task.count()).toBe(0);
  });

  it("returns 403 when a member deletes someone else's task", async () => {
    const { ws, project } = await setup();
    const task = await createTask(ws.workspace.id, project.id, ws.owner.id);

    const res = await request(app).delete(`${tasksUrl(ws)}/${task.id}`).set(auth(ws.member.accessToken));

    expect(res.status).toBe(403);
    expect(await prisma.task.count()).toBe(1);
  });

  it("lets an admin delete someone else's task", async () => {
    const { ws, project } = await setup();
    const task = await createTask(ws.workspace.id, project.id, ws.member.id);

    const res = await request(app).delete(`${tasksUrl(ws)}/${task.id}`).set(auth(ws.admin.accessToken));

    expect(res.status).toBe(204);
    expect(await prisma.task.count()).toBe(0);
  });
});

describe('GET /tasks', () => {
  it('applies status and assigneeId filters together', async () => {
    const { ws, project } = await setup();
    const t = (overrides: object) => createTask(ws.workspace.id, project.id, ws.owner.id, overrides);
    const match = await t({ status: 'DONE', assigneeId: ws.member.id });
    await t({ status: 'DONE', assigneeId: ws.admin.id }); // wrong assignee
    await t({ status: 'TODO', assigneeId: ws.member.id }); // wrong status
    await t({ status: 'DONE' }); // no assignee

    const res = await request(app)
      .get(`${tasksUrl(ws)}?status=DONE&assigneeId=${ws.member.id}`)
      .set(auth(ws.member.accessToken));

    expect(res.status).toBe(200);
    expect((res.body as ListBody).data.map((x) => x.id)).toEqual([match.id]);
  });

  it('returns 400 for an unknown priority', async () => {
    const { ws } = await setup();

    const res = await request(app).get(`${tasksUrl(ws)}?priority=SUPER`).set(auth(ws.member.accessToken));

    expect(res.status).toBe(400);
  });
});
