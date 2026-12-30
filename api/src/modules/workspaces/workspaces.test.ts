import type { Express } from 'express';
import request from 'supertest';
import { expectError } from '../../../test/expect-error.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { createOutsider, createWorkspaceWith, resetDb } from '../../../test/helpers.js';
import { createApp } from '../../app.js';
import { prisma } from '../../shared/db.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('POST /api/workspaces', () => {
  it('creates a workspace with a trimmed name and makes the creator its owner', async () => {
    const user = await createOutsider();

    const res = await request(app)
      .post('/api/workspaces')
      .set(auth(user.accessToken))
      .send({ name: '  Acme  ' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ data: { name: 'Acme', role: 'OWNER' } });

    const { data } = res.body as { data: { id: string } };
    const membership = await prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: user.id, workspaceId: data.id } },
    });
    expect(membership?.role).toBe('OWNER');
  });

  it.each([
    ['an empty name', { name: '' }],
    ['no body', undefined],
    ['an unknown field', { name: 'A', extra: 1 }],
  ])('returns 400 VALIDATION_ERROR for %s', async (_label, body) => {
    const user = await createOutsider();

    const req = request(app).post('/api/workspaces').set(auth(user.accessToken));
    const res = await (body === undefined ? req : req.send(body));

    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).post('/api/workspaces').send({ name: 'Acme' });

    expect(res.status).toBe(401);
  });

  it('gives the creator access right away', async () => {
    const user = await createOutsider();
    const created = await request(app)
      .post('/api/workspaces')
      .set(auth(user.accessToken))
      .send({ name: 'Acme' });
    const { data } = created.body as { data: { id: string } };

    const res = await request(app).get(`/api/workspaces/${data.id}`).set(auth(user.accessToken));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { id: data.id, role: 'OWNER' } });
  });
});

describe('GET /api/workspaces', () => {
  it('lists only my workspaces with my role in each', async () => {
    const a = await createWorkspaceWith();
    const b = await createWorkspaceWith();
    await createWorkspaceWith(); // C: the user is not a member
    const user = a.owner;
    await prisma.membership.create({
      data: { userId: user.id, workspaceId: b.workspace.id, role: 'MEMBER' },
    });

    const res = await request(app).get('/api/workspaces').set(auth(user.accessToken));

    expect(res.status).toBe(200);
    const { data } = res.body as { data: { id: string; role: string }[] };
    expect(data).toHaveLength(2);
    expect(data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: a.workspace.id, role: 'OWNER' }),
        expect.objectContaining({ id: b.workspace.id, role: 'MEMBER' }),
      ]),
    );
  });

  it('returns an empty list for a user without workspaces', async () => {
    await createWorkspaceWith();
    const outsider = await createOutsider();

    const res = await request(app).get('/api/workspaces').set(auth(outsider.accessToken));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [] });
  });
});

describe('PATCH /api/workspaces/:workspaceId', () => {
  it.each(['owner', 'admin'] as const)('lets the %s rename the workspace', async (who) => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .patch(`/api/workspaces/${ws.workspace.id}`)
      .set(auth(ws[who].accessToken))
      .send({ name: '  Renamed ' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { id: ws.workspace.id, name: 'Renamed' } });
    const stored = await prisma.workspace.findUnique({ where: { id: ws.workspace.id } });
    expect(stored?.name).toBe('Renamed');
  });

  it('returns 403 for a member and keeps the name', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .patch(`/api/workspaces/${ws.workspace.id}`)
      .set(auth(ws.member.accessToken))
      .send({ name: 'Renamed' });

    expectError(res, 403, 'FORBIDDEN');
    const stored = await prisma.workspace.findUnique({ where: { id: ws.workspace.id } });
    expect(stored?.name).toBe(ws.workspace.name);
  });

  it('returns 404 for an outsider', async () => {
    const ws = await createWorkspaceWith();
    const outsider = await createOutsider();

    const res = await request(app)
      .patch(`/api/workspaces/${ws.workspace.id}`)
      .set(auth(outsider.accessToken))
      .send({ name: 'Renamed' });

    expectError(res, 404, 'WORKSPACE_NOT_FOUND');
  });

  it.each([
    ['an empty body', {}],
    ['an empty name', { name: '' }],
  ])('returns 400 for %s', async (_label, body) => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .patch(`/api/workspaces/${ws.workspace.id}`)
      .set(auth(ws.owner.accessToken))
      .send(body);

    expectError(res, 400, 'VALIDATION_ERROR');
  });
});
