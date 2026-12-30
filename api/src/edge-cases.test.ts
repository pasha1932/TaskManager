import express, { type Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { expectError } from '../test/expect-error.js';
import { createProject, createTask, createWorkspaceWith, resetDb } from '../test/helpers.js';
import { createApp } from './app.js';
import { errorHandler } from './middlewares/error-handler.js';
import { requestId } from './middlewares/request-id.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

describe('upper-case uuids', () => {
  // Ids are stored as text, so before idSchema lower-cased them every one of these returned 404.
  it.each([
    ['workspace in the URL (requireMembership)', 'get', ({ ws }: Ctx) => `/api/workspaces/${up(ws.workspace.id)}`, 200],
    ['task in the URL (taskParamsSchema)', 'get', ({ base, task }: Ctx) => `${base}/tasks/${up(task.id)}`, 200],
    ['task in the URL (loadTask)', 'get', ({ base, task }: Ctx) => `${base}/tasks/${up(task.id)}/comments`, 200],
    ['project in the URL', 'get', ({ base, project }: Ctx) => `${base}/projects/${up(project.id)}`, 200],
  ] as const)('finds the %s', async (_label, method, path, expected) => {
    const ctx = await setup();

    const res = await request(app)[method](path(ctx)).set(ctx.auth);

    expect(res.status).toBe(expected);
  });

  it('accepts upper-case ids in the body', async () => {
    const ctx = await setup();

    const res = await request(app)
      .post(`${ctx.base}/tasks`)
      .set(ctx.auth)
      .send({ projectId: up(ctx.project.id), title: 'T', assigneeId: up(ctx.ws.admin.id) });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      data: { projectId: ctx.project.id, assignee: { id: ctx.ws.admin.id } },
    });
  });
});

describe('unexpected errors', () => {
  it('returns 500 INTERNAL_ERROR without the message or the stack', async () => {
    // a throw-away app: a route added after createApp() would land behind its 404 handler
    const boom = express();
    boom.use(requestId);
    boom.get('/boom', () => {
      throw new Error('db password is hunter2');
    });
    boom.use(errorHandler);

    const res = await request(boom).get('/boom');

    const body = expectError(res, 500, 'INTERNAL_ERROR');
    expect(body.error.message).toBe('Something went wrong');
    const text = JSON.stringify(res.body);
    for (const leak of ['hunter2', 'stack', 'prisma', '    at ', '.ts:']) {
      expect(text, leak).not.toContain(leak);
    }
  });
});

type Ctx = Awaited<ReturnType<typeof setup>>;

const up = (id: string) => id.toUpperCase();

async function setup() {
  const ws = await createWorkspaceWith();
  const project = await createProject(ws.workspace.id);
  const task = await createTask(ws.workspace.id, project.id, ws.owner.id);
  return {
    ws,
    project,
    task,
    base: `/api/workspaces/${ws.workspace.id}`,
    auth: { Authorization: `Bearer ${ws.member.accessToken}` },
  };
}
