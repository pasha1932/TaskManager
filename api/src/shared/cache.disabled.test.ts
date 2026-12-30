import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { expectError } from '../../test/expect-error.js';
import { createWorkspaceWith, resetDb } from '../../test/helpers.js';
import { createApp } from '../app.js';
import { isRedisReady } from './redis.js';

// connectRedis() is deliberately NOT called: the client exists but is not connected,
// exactly like production while Redis is down → every cached() call goes straight to Postgres
let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

type Ws = Awaited<ReturnType<typeof createWorkspaceWith>>;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const projectsUrl = (ws: Ws) => `/api/workspaces/${ws.workspace.id}/projects`;

describe('without redis (fail-open)', () => {
  it('redis is not ready in this file', () => {
    expect(isRedisReady()).toBe(false);
  });

  it('a member gets 200, an outsider 404', async () => {
    const ws = await createWorkspaceWith();
    const other = await createWorkspaceWith();
    await request(app).get(projectsUrl(ws)).set(auth(ws.member.accessToken)).expect(200);
    expectError(await request(app).get(projectsUrl(ws)).set(auth(other.owner.accessToken)), 404, 'WORKSPACE_NOT_FOUND');
  });

  it('role changes apply without any cache', async () => {
    const ws = await createWorkspaceWith();
    await request(app)
      .patch(`/api/workspaces/${ws.workspace.id}/members/${ws.admin.id}`)
      .set(auth(ws.owner.accessToken))
      .send({ role: 'MEMBER' })
      .expect(200);
    const res = await request(app).post(projectsUrl(ws)).set(auth(ws.admin.accessToken)).send({ name: 'X' });
    expectError(res, 403, 'FORBIDDEN');
  });

  it('health reports redis as down, still 200', async () => {
    // REDIS_URL is set in .env.test, but the client is not connected → 'down', and still 200
    const res = await request(app).get('/health/ready').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up', redis: 'down' });
  });
});
