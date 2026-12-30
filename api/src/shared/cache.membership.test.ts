import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { expectError } from '../../test/expect-error.js';
import { createWorkspaceWith, resetDb } from '../../test/helpers.js';
import { createApp } from '../app.js';
import { cacheKeys } from './cache.js';
import { config } from './config.js';
import { closeRedis, connectRedis, isRedisReady, redis } from './redis.js';

beforeAll(async () => {
  if (!config.REDIS_URL?.endsWith('/1')) throw new Error('cache tests must use redis db /1 (see .env.test)');
  await connectRedis();
  if (!isRedisReady()) throw new Error('redis is not running: docker compose up -d redis');
});
afterAll(() => closeRedis());

let app: Express;

beforeEach(async () => {
  await resetDb();
  await redis!.flushDb();
  app = createApp();
});

type Ws = Awaited<ReturnType<typeof createWorkspaceWith>>;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const projectsUrl = (ws: Ws) => `/api/workspaces/${ws.workspace.id}/projects`;
const membersUrl = (ws: Ws) => `/api/workspaces/${ws.workspace.id}/members`;
const key = (ws: Ws, userId: string) => cacheKeys.membership(ws.workspace.id, userId);

describe('membership cache', () => {
  it('stores the role after a request, with a short TTL', async () => {
    const ws = await createWorkspaceWith();
    await request(app).get(projectsUrl(ws)).set(auth(ws.admin.accessToken)).expect(200);

    expect(await redis!.get(key(ws, ws.admin.id))).toBe('"ADMIN"');
    const ttl = await redis!.ttl(key(ws, ws.admin.id));
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);
  });

  it('does not cache "not a member"', async () => {
    const ws = await createWorkspaceWith();
    const other = await createWorkspaceWith();
    const res = await request(app).get(projectsUrl(ws)).set(auth(other.owner.accessToken));
    expectError(res, 404, 'WORKSPACE_NOT_FOUND');

    expect(await redis!.exists(key(ws, other.owner.id))).toBe(0);
  });

  it('a removed member loses access immediately', async () => {
    const ws = await createWorkspaceWith();
    await request(app).get(projectsUrl(ws)).set(auth(ws.member.accessToken)).expect(200);

    await request(app).delete(`${membersUrl(ws)}/${ws.member.id}`).set(auth(ws.owner.accessToken)).expect(204);

    const res = await request(app).get(projectsUrl(ws)).set(auth(ws.member.accessToken));
    expectError(res, 404, 'WORKSPACE_NOT_FOUND');
  });

  it('a member who left loses access immediately', async () => {
    const ws = await createWorkspaceWith();
    await request(app).get(projectsUrl(ws)).set(auth(ws.member.accessToken)).expect(200);

    await request(app).post(`${membersUrl(ws)}/leave`).set(auth(ws.member.accessToken)).expect(204);

    const res = await request(app).get(projectsUrl(ws)).set(auth(ws.member.accessToken));
    expectError(res, 404, 'WORKSPACE_NOT_FOUND');
  });

  it('a demoted admin loses admin rights immediately', async () => {
    const ws = await createWorkspaceWith();
    await request(app).get(projectsUrl(ws)).set(auth(ws.admin.accessToken)).expect(200);

    await request(app)
      .patch(`${membersUrl(ws)}/${ws.admin.id}`)
      .set(auth(ws.owner.accessToken))
      .send({ role: 'MEMBER' })
      .expect(200);

    const res = await request(app).post(projectsUrl(ws)).set(auth(ws.admin.accessToken)).send({ name: 'X' });
    expectError(res, 403, 'FORBIDDEN');
  });

  it('ownership transfer takes effect for both users immediately', async () => {
    const ws = await createWorkspaceWith();
    await request(app).get(projectsUrl(ws)).set(auth(ws.owner.accessToken)).expect(200);
    await request(app).get(projectsUrl(ws)).set(auth(ws.admin.accessToken)).expect(200);

    await request(app)
      .post(`/api/workspaces/${ws.workspace.id}/transfer-ownership`)
      .set(auth(ws.owner.accessToken))
      .send({ userId: ws.admin.id })
      .expect(200);

    const asOld = await request(app).delete(`/api/workspaces/${ws.workspace.id}`).set(auth(ws.owner.accessToken));
    expectError(asOld, 403, 'FORBIDDEN');
    await request(app).delete(`/api/workspaces/${ws.workspace.id}`).set(auth(ws.admin.accessToken)).expect(204);
  });

  it('deleting a workspace clears the cache of every member', async () => {
    const ws = await createWorkspaceWith();
    for (const u of [ws.owner, ws.admin, ws.member]) {
      await request(app).get(projectsUrl(ws)).set(auth(u.accessToken)).expect(200);
    }

    await request(app).delete(`/api/workspaces/${ws.workspace.id}`).set(auth(ws.owner.accessToken)).expect(204);

    expect(await redis!.exists([key(ws, ws.owner.id), key(ws, ws.admin.id), key(ws, ws.member.id)])).toBe(0);
  });
});
