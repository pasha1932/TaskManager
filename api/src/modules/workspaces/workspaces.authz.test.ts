import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import { errorWithoutRequestId, expectError } from '../../../test/expect-error.js';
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
const url = (workspaceId: string) => `/api/workspaces/${workspaceId}`;

describe('GET /api/workspaces/:workspaceId', () => {
  it('returns 401 without a token', async () => {
    const { workspace } = await createWorkspaceWith();

    const res = await request(app).get(url(workspace.id));

    expectError(res, 401, 'TOKEN_MISSING');
  });

  it('returns 404 WORKSPACE_NOT_FOUND for an outsider', async () => {
    const { workspace } = await createWorkspaceWith();
    const outsider = await createOutsider();

    const res = await request(app).get(url(workspace.id)).set(auth(outsider.accessToken));

    expectError(res, 404, 'WORKSPACE_NOT_FOUND');
  });

  it('returns 404 (not 500) for an id that is not a uuid', async () => {
    const { owner } = await createWorkspaceWith();

    const res = await request(app).get(url('not-a-uuid')).set(auth(owner.accessToken));

    expectError(res, 404, 'WORKSPACE_NOT_FOUND');
  });

  it('returns the workspace and the role for a member', async () => {
    const { workspace, member } = await createWorkspaceWith();

    const res = await request(app).get(url(workspace.id)).set(auth(member.accessToken));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: {id: workspace.id, role: 'MEMBER'} });
  });

  it('does not let a member of workspace A read workspace B', async () => {
    const a = await createWorkspaceWith();
    const b = await createWorkspaceWith();

    const res = await request(app).get(url(b.workspace.id)).set(auth(a.owner.accessToken));

    expectError(res, 404, 'WORKSPACE_NOT_FOUND');
  });

  it('answers a non-existent workspace exactly like a foreign one', async () => {
    const { workspace } = await createWorkspaceWith();
    const outsider = await createOutsider();

    const foreign = await request(app).get(url(workspace.id)).set(auth(outsider.accessToken));
    const nonExistent = await request(app).get(url(randomUUID())).set(auth(outsider.accessToken));

    expectError(nonExistent, 404, 'WORKSPACE_NOT_FOUND');
    // requestId differs per request, everything else must be identical
    expect(errorWithoutRequestId(nonExistent)).toEqual(errorWithoutRequestId(foreign));
  });
});

describe('DELETE /api/workspaces/:workspaceId', () => {
  it('returns 403 for a member', async () => {
    const { workspace, member } = await createWorkspaceWith();

    const res = await request(app).delete(url(workspace.id)).set(auth(member.accessToken));

    expectError(res, 403, 'FORBIDDEN');
    expect(await prisma.workspace.count({ where: { id: workspace.id } })).toBe(1);
  });

  it('returns 403 for an admin', async () => {
    const { workspace, admin } = await createWorkspaceWith();

    const res = await request(app).delete(url(workspace.id)).set(auth(admin.accessToken));

    expectError(res, 403, 'FORBIDDEN');
    expect(await prisma.workspace.count({ where: { id: workspace.id } })).toBe(1);
  });

  it('deletes the workspace with everything inside for the owner', async () => {
    const { workspace, owner } = await createWorkspaceWith();
    await prisma.project.create({ data: { workspaceId: workspace.id, name: 'P' } });

    const res = await request(app).delete(url(workspace.id)).set(auth(owner.accessToken));
    const after = await request(app).get(url(workspace.id)).set(auth(owner.accessToken));

    expect(res.status).toBe(204);
    expect(after.status).toBe(404);
    // Cascade from schema.prisma: memberships and projects are gone too.
    expect(await prisma.membership.count({ where: { workspaceId: workspace.id } })).toBe(0);
    expect(await prisma.project.count({ where: { workspaceId: workspace.id } })).toBe(0);
  });
});
