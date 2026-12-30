import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { expectError } from './expect-error.js';
import {
  createComment,
  createOutsider,
  createProject,
  createTask,
  createWorkspaceWith,
  resetDb,
} from './helpers.js';

vi.mock('../src/jobs/queue.js', () => ({
  enqueueEmail: vi.fn().mockResolvedValue(undefined),
  closeEmailQueue: vi.fn().mockResolvedValue(undefined),
}));

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function setup() {
  const ws = await createWorkspaceWith();
  const workspaceId = ws.workspace.id;
  const project = await createProject(workspaceId);
  const emptyProject = await createProject(workspaceId, { name: 'Empty' });
  const archivedProject = await createProject(workspaceId, { name: 'Old', archivedAt: new Date() });
  const task = await createTask(workspaceId, project.id, ws.owner.id);
  const comment = await createComment(task.id, ws.owner.id);
  const invite = await request(app)
    .post(`/api/workspaces/${workspaceId}/invitations`)
    .set(auth(ws.owner.accessToken))
    .send({ email: `inv-${randomUUID()}@test.local`, role: 'MEMBER' });
  expect(invite.status).toBe(201);
  const invitationId = (invite.body as { data: { invitation: { id: string } } }).data.invitation.id;
  const tokens = {
    OWNER: ws.owner.accessToken,
    ADMIN: ws.admin.accessToken,
    MEMBER: ws.member.accessToken,
  };
  return { ...ws, project, emptyProject, archivedProject, task, comment, invitationId, tokens };
}

type Ctx = Awaited<ReturnType<typeof setup>>;
type Send = (c: Ctx, token: string) => request.Test;

const ROLES = ['OWNER', 'ADMIN', 'MEMBER'] as const;
const ws = (c: Ctx) => `/api/workspaces/${c.workspace.id}`;
const email = () => `x-${randomUUID()}@test.local`;

const cases: [string, Send, number, number, number][] = [
  ['update workspace', (c, t) => request(app).patch(ws(c)).set(auth(t)).send({ name: 'New' }), 200, 200, 403],
  ['delete workspace', (c, t) => request(app).delete(ws(c)).set(auth(t)), 204, 403, 403],
  [
    'transfer ownership',
    (c, t) => request(app).post(`${ws(c)}/transfer-ownership`).set(auth(t)).send({ userId: c.admin.id }),
    200, 403, 403,
  ],

  [
    'invite member',
    (c, t) => request(app).post(`${ws(c)}/invitations`).set(auth(t)).send({ email: email(), role: 'MEMBER' }),
    201, 201, 403,
  ],
  ['list invitations', (c, t) => request(app).get(`${ws(c)}/invitations`).set(auth(t)), 200, 200, 403],
  [
    'revoke invitation',
    (c, t) => request(app).delete(`${ws(c)}/invitations/${c.invitationId}`).set(auth(t)),
    204, 204, 403,
  ],
  [
    'change member role',
    (c, t) => request(app).patch(`${ws(c)}/members/${c.member.id}`).set(auth(t)).send({ role: 'ADMIN' }),
    200, 403, 403,
  ],
  ['remove member', (c, t) => request(app).delete(`${ws(c)}/members/${c.member.id}`).set(auth(t)), 204, 204, 403],

  ['create project', (c, t) => request(app).post(`${ws(c)}/projects`).set(auth(t)).send({ name: 'P' }), 201, 201, 403],
  [
    'update project',
    (c, t) => request(app).patch(`${ws(c)}/projects/${c.project.id}`).set(auth(t)).send({ name: 'P2' }),
    200, 200, 403,
  ],
  [
    'archive project',
    (c, t) => request(app).post(`${ws(c)}/projects/${c.project.id}/archive`).set(auth(t)),
    200, 200, 403,
  ],
  [
    'unarchive project',
    (c, t) => request(app).post(`${ws(c)}/projects/${c.archivedProject.id}/unarchive`).set(auth(t)),
    200, 200, 403,
  ],
  [
    'delete project',
    (c, t) => request(app).delete(`${ws(c)}/projects/${c.emptyProject.id}`).set(auth(t)),
    204, 403, 403,
  ],

  [
    'create task',
    (c, t) => request(app).post(`${ws(c)}/tasks`).set(auth(t)).send({ projectId: c.project.id, title: 'T' }),
    201, 201, 201,
  ],
  [
    'update task',
    (c, t) => request(app).patch(`${ws(c)}/tasks/${c.task.id}`).set(auth(t)).send({ title: 'T2' }),
    200, 200, 200,
  ],
  [
    'delete task of another user',
    (c, t) => request(app).delete(`${ws(c)}/tasks/${c.task.id}`).set(auth(t)),
    204, 204, 403,
  ],

  [
    'create comment',
    (c, t) => request(app).post(`${ws(c)}/tasks/${c.task.id}/comments`).set(auth(t)).send({ body: 'Hi' }),
    201, 201, 201,
  ],
  [
    'delete comment of another user',
    (c, t) => request(app).delete(`${ws(c)}/tasks/${c.task.id}/comments/${c.comment.id}`).set(auth(t)),
    204, 204, 403,
  ],

  ['read audit log', (c, t) => request(app).get(`${ws(c)}/audit`).set(auth(t)), 200, 200, 403],
];

describe.each(cases)('%s', (_name, send, ...expected) => {
  it.each(ROLES.map((role, i) => [role, expected[i]] as const))('%s → %i', async (role, status) => {
    const c = await setup();

    const res = await send(c, c.tokens[role]);

    expect(res.status).toBe(status);
  });

  it('outsider → 404', async () => {
    const c = await setup();
    const outsider = await createOutsider();

    const res = await send(c, outsider.accessToken);

    expectError(res, 404, 'WORKSPACE_NOT_FOUND');
  });
});
