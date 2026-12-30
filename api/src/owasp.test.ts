import argon2 from 'argon2';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectError } from '../test/expect-error.js';
import { createOutsider, createProject, createTask, createWorkspaceWith, registerUser, resetDb } from '../test/helpers.js';
import { createApp } from './app.js';
import { prisma } from './shared/db.js';
import { logger } from './shared/logger.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('A01 mass assignment', () => {
  it('rejects PATCH of a task with workspaceId / createdById and changes nothing', async () => {
    const a = await createWorkspaceWith();
    const b = await createWorkspaceWith();
    const outsider = await createOutsider();
    const project = await createProject(a.workspace.id);
    const task = await createTask(a.workspace.id, project.id, a.owner.id, { title: 'Original' });

    const res = await request(app)
      .patch(`/api/workspaces/${a.workspace.id}/tasks/${task.id}`)
      .set(auth(a.member.accessToken))
      .send({ title: 'Hijacked', workspaceId: b.workspace.id, createdById: outsider.id });

    expectError(res, 400, 'VALIDATION_ERROR');
    const saved = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(saved).toMatchObject({ title: 'Original', workspaceId: a.workspace.id, createdById: a.owner.id });
  });

  it('rejects POST of a task with createdById', async () => {
    const a = await createWorkspaceWith();
    const project = await createProject(a.workspace.id);

    const res = await request(app)
      .post(`/api/workspaces/${a.workspace.id}/tasks`)
      .set(auth(a.member.accessToken))
      .send({ projectId: project.id, title: 'T', createdById: a.owner.id });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(await prisma.task.count()).toBe(0);
  });
});

describe('A07 user enumeration', () => {
  it('answers the same for an unknown email and a wrong password, and always runs argon2.verify', async () => {
    const { user } = await registerUser(app);
    const verify = vi.spyOn(argon2, 'verify');

    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: 'whatever1' });
    const wrong = await request(app).post('/api/auth/login').send({ email: user.email, password: 'whatever1' });

    expectError(unknown, 401, 'INVALID_CREDENTIALS');
    expectError(wrong, 401, 'INVALID_CREDENTIALS');
    expect((unknown.body as { error: { message: string } }).error.message).toBe(
      (wrong.body as { error: { message: string } }).error.message,
    );
    expect(verify).toHaveBeenCalledTimes(2);
  });
});

describe('A09 logging of rate limits', () => {
  it('logs rate_limited with the limiter and IP, without email or password', async () => {
    const warn = vi.spyOn(logger, 'warn');
    const credentials = { email: 'victim@test.local', password: 'super-secret-pass' };

    for (let i = 0; i < 6; i++) await request(app).post('/api/auth/login').send(credentials);

    const calls = warn.mock.calls.filter(([obj]) => (obj as { event?: string }).event === 'rate_limited');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[0]).toMatchObject({ event: 'rate_limited', limiter: 'login', ip: expect.any(String) as unknown });
    const logged = JSON.stringify(calls);
    expect(logged).not.toContain(credentials.email);
    expect(logged).not.toContain(credentials.password);
  });
});
