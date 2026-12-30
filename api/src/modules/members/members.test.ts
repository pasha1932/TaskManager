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

type Ws = Awaited<ReturnType<typeof createWorkspaceWith>>;

const membersUrl = (ws: Ws) => `/api/workspaces/${ws.workspace.id}/members`;
const invitationsUrl = (ws: Ws) => `/api/workspaces/${ws.workspace.id}/invitations`;
const acceptUrl = (token: string) => `/api/invitations/${token}/accept`;

function roleOf(ws: Ws, userId: string) {
  return prisma.membership
    .findUnique({ where: { userId_workspaceId: { userId, workspaceId: ws.workspace.id } } })
    .then((m) => m?.role ?? null);
}

/** Sends an invitation and returns the raw token taken from inviteUrl. */
async function invite(ws: Ws, token: string, email: string, role: 'ADMIN' | 'MEMBER' = 'MEMBER') {
  const res = await request(app).post(invitationsUrl(ws)).set(auth(token)).send({ email, role });
  expect(res.status).toBe(201);
  const { data } = res.body as { data: { inviteUrl: string } };
  return data.inviteUrl.split('/invite/')[1];
}

describe('GET /members', () => {
  it('lists all 3 members without passwordHash', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app).get(membersUrl(ws)).set(auth(ws.member.accessToken));

    expect(res.status).toBe(200);
    const { data } = res.body as { data: { userId: string; role: string }[] };
    expect(data).toHaveLength(3);
    expect(data.map((m) => m.role).sort()).toEqual(['ADMIN', 'MEMBER', 'OWNER']);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });
});

describe('PATCH /members/:memberId', () => {
  it('lets the owner make a member an admin', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .patch(`${membersUrl(ws)}/${ws.member.id}`)
      .set(auth(ws.owner.accessToken))
      .send({ role: 'ADMIN' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { userId: ws.member.id, role: 'ADMIN' } });
    expect(await roleOf(ws, ws.member.id)).toBe('ADMIN');
  });

  it('returns 403 when an admin changes a role', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .patch(`${membersUrl(ws)}/${ws.member.id}`)
      .set(auth(ws.admin.accessToken))
      .send({ role: 'ADMIN' });

    expect(res.status).toBe(403);
    expect(await roleOf(ws, ws.member.id)).toBe('MEMBER');
  });

  it('returns 409 when the owner changes their own role', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .patch(`${membersUrl(ws)}/${ws.owner.id}`)
      .set(auth(ws.owner.accessToken))
      .send({ role: 'MEMBER' });

    expectError(res, 409, 'CANNOT_CHANGE_OWN_ROLE');
  });

  it('returns 400 for role OWNER', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .patch(`${membersUrl(ws)}/${ws.member.id}`)
      .set(auth(ws.owner.accessToken))
      .send({ role: 'OWNER' });

    expect(res.status).toBe(400);
    expect(await roleOf(ws, ws.member.id)).toBe('MEMBER');
  });
});

describe('DELETE /members/:memberId', () => {
  it('lets an admin remove a member and unassigns their tasks', async () => {
    const ws = await createWorkspaceWith();
    const project = await prisma.project.create({
      data: { workspaceId: ws.workspace.id, name: 'P' },
    });
    const task = await prisma.task.create({
      data: {
        workspaceId: ws.workspace.id,
        projectId: project.id,
        title: 'T',
        createdById: ws.owner.id,
        assigneeId: ws.member.id,
      },
    });

    const res = await request(app)
      .delete(`${membersUrl(ws)}/${ws.member.id}`)
      .set(auth(ws.admin.accessToken));

    expect(res.status).toBe(204);
    expect(await roleOf(ws, ws.member.id)).toBeNull();
    const after = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(after.assigneeId).toBeNull();
  });

  it('returns 403 when an admin removes another admin', async () => {
    const ws = await createWorkspaceWith();
    const admin2 = await createOutsider();
    await prisma.membership.create({
      data: { userId: admin2.id, workspaceId: ws.workspace.id, role: 'ADMIN' },
    });

    const res = await request(app)
      .delete(`${membersUrl(ws)}/${admin2.id}`)
      .set(auth(ws.admin.accessToken));

    expect(res.status).toBe(403);
    expect(await roleOf(ws, admin2.id)).toBe('ADMIN');
  });

  it('returns 409 when removing yourself', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .delete(`${membersUrl(ws)}/${ws.admin.id}`)
      .set(auth(ws.admin.accessToken));

    expectError(res, 409, 'USE_LEAVE_TO_REMOVE_YOURSELF');
  });
});

describe('POST /members/leave', () => {
  it('lets a member leave', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app).post(`${membersUrl(ws)}/leave`).set(auth(ws.member.accessToken));

    expect(res.status).toBe(204);
    expect(await roleOf(ws, ws.member.id)).toBeNull();
  });

  it('returns 409 for the owner', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app).post(`${membersUrl(ws)}/leave`).set(auth(ws.owner.accessToken));

    expectError(res, 409, 'OWNER_MUST_TRANSFER_OWNERSHIP');
    expect(await roleOf(ws, ws.owner.id)).toBe('OWNER');
  });
});

describe('POST /invitations', () => {
  it('returns 403 when an admin invites with role ADMIN', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .post(invitationsUrl(ws))
      .set(auth(ws.admin.accessToken))
      .send({ email: 'new@test.com', role: 'ADMIN' });

    expect(res.status).toBe(403);
  });

  it('returns 409 for the email of an existing member', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .post(invitationsUrl(ws))
      .set(auth(ws.owner.accessToken))
      .send({ email: ws.member.email });

    expectError(res, 409, 'ALREADY_MEMBER');
  });

  it('invalidates the old link when the same email is invited again', async () => {
    const ws = await createWorkspaceWith();
    const guest = await createOutsider();
    const oldToken = await invite(ws, ws.owner.accessToken, guest.email);
    await invite(ws, ws.owner.accessToken, guest.email);

    const res = await request(app).post(acceptUrl(oldToken)).set(auth(guest.accessToken));

    expectError(res, 404, 'INVITATION_NOT_FOUND');
  });
});

describe('POST /api/invitations/:token/accept', () => {
  it('makes the invited user a member with the invited role', async () => {
    const ws = await createWorkspaceWith();
    const guest = await createOutsider();
    const token = await invite(ws, ws.owner.accessToken, guest.email, 'ADMIN');

    const res = await request(app).post(acceptUrl(token)).set(auth(guest.accessToken));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { workspaceId: ws.workspace.id, role: 'ADMIN' } });
    expect(await roleOf(ws, guest.id)).toBe('ADMIN');
  });

  it('returns 403 for a user with another email', async () => {
    const ws = await createWorkspaceWith();
    const guest = await createOutsider();
    const stranger = await createOutsider();
    const token = await invite(ws, ws.owner.accessToken, guest.email);

    const res = await request(app).post(acceptUrl(token)).set(auth(stranger.accessToken));

    expectError(res, 403, 'INVITATION_EMAIL_MISMATCH');
    expect(await roleOf(ws, stranger.id)).toBeNull();
  });

  it('returns 410 for an expired invitation', async () => {
    const ws = await createWorkspaceWith();
    const guest = await createOutsider();
    const token = await invite(ws, ws.owner.accessToken, guest.email);
    await prisma.invitation.update({
      where: { workspaceId_email: { workspaceId: ws.workspace.id, email: guest.email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const res = await request(app).post(acceptUrl(token)).set(auth(guest.accessToken));

    expectError(res, 410, 'INVITATION_EXPIRED');
    expect(await roleOf(ws, guest.id)).toBeNull();
  });

  it('returns 404 when accepted a second time', async () => {
    const ws = await createWorkspaceWith();
    const guest = await createOutsider();
    const token = await invite(ws, ws.owner.accessToken, guest.email);
    await request(app).post(acceptUrl(token)).set(auth(guest.accessToken)).expect(200);

    const res = await request(app).post(acceptUrl(token)).set(auth(guest.accessToken));

    expect(res.status).toBe(404);
  });
});

describe('POST /transfer-ownership', () => {
  const transferUrl = (ws: Ws) => `/api/workspaces/${ws.workspace.id}/transfer-ownership`;

  it('swaps roles, after which the old owner can leave', async () => {
    const ws = await createWorkspaceWith();

    const res = await request(app)
      .post(transferUrl(ws))
      .set(auth(ws.owner.accessToken))
      .send({ userId: ws.member.id });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { ownerId: ws.member.id } });
    expect(await roleOf(ws, ws.member.id)).toBe('OWNER');
    expect(await roleOf(ws, ws.owner.id)).toBe('ADMIN');

    const leave = await request(app).post(`${membersUrl(ws)}/leave`).set(auth(ws.owner.accessToken));
    expect(leave.status).toBe(204);
  });

  it('returns 422 for a user who is not a member', async () => {
    const ws = await createWorkspaceWith();
    const outsider = await createOutsider();

    const res = await request(app)
      .post(transferUrl(ws))
      .set(auth(ws.owner.accessToken))
      .send({ userId: outsider.id });

    expectError(res, 422, 'TARGET_NOT_A_MEMBER');
    expect(await roleOf(ws, ws.owner.id)).toBe('OWNER');
  });
});
