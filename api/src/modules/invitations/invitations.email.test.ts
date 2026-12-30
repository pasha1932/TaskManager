import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkspaceWith, resetDb } from '../../../test/helpers.js';
import { createApp } from '../../app.js';
import { enqueueEmail } from '../../jobs/queue.js';
import { prisma } from '../../shared/db.js';

vi.mock('../../jobs/queue.js', () => ({
  enqueueEmail: vi.fn().mockResolvedValue(undefined),
  closeEmailQueue: vi.fn().mockResolvedValue(undefined),
}));

const enqueue = vi.mocked(enqueueEmail);
let app: Express;

beforeEach(async () => {
  await resetDb();
  enqueue.mockClear();
  app = createApp();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type InviteBody = { data: { invitation: { id: string }; inviteUrl: string } };

describe('POST /invitations → email job', () => {
  it('enqueues an invitation email with the same token as inviteUrl', async () => {
    const { workspace, owner } = await createWorkspaceWith();

    const res = await request(app)
      .post(`/api/workspaces/${workspace.id}/invitations`)
      .set(auth(owner.accessToken))
      .send({ email: 'Friend@Test.local', role: 'MEMBER' });

    expect(res.status).toBe(201);
    expect(enqueue).toHaveBeenCalledTimes(1);
    const [job] = enqueue.mock.calls[0];
    expect(job).toMatchObject({
      kind: 'invitation',
      to: 'friend@test.local',
      workspaceName: workspace.name,
      inviterName: owner.name,
    });
    const token = (job as { token: string }).token;
    expect((res.body as InviteBody).data.inviteUrl.endsWith(`/invite/${token}`)).toBe(true);
  });

  it('still returns 201 and keeps the invitation when the queue is down', async () => {
    const { workspace, owner } = await createWorkspaceWith();
    enqueue.mockRejectedValueOnce(new Error('redis down'));

    const res = await request(app)
      .post(`/api/workspaces/${workspace.id}/invitations`)
      .set(auth(owner.accessToken))
      .send({ email: 'friend@test.local', role: 'MEMBER' });

    expect(res.status).toBe(201);
    const { invitation, inviteUrl } = (res.body as InviteBody).data;
    expect(inviteUrl).toContain('/invite/');
    await expect(prisma.invitation.findUnique({ where: { id: invitation.id } })).resolves.not.toBeNull();
  });
});
