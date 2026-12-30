import type { Express } from 'express';
import request from 'supertest';
import { expectError } from '../../../test/expect-error.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createComment,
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

type CommentDto = {
  id: string;
  body: string;
  author: { id: string; name: string; isMember: boolean };
  edited: boolean;
};
type ListBody = { data: CommentDto[]; meta: { total: number } };

const MINUTE = 60 * 1000;

/** A workspace with one project and one task (created by the owner). */
async function setup(projectOverrides = {}) {
  const ws = await createWorkspaceWith();
  const project = await createProject(ws.workspace.id, projectOverrides);
  const task = await createTask(ws.workspace.id, project.id, ws.owner.id);
  const url = (taskId = task.id) => `/api/workspaces/${ws.workspace.id}/tasks/${taskId}/comments`;
  return { ws, project, task, url };
}

describe('POST /comments', () => {
  it('lets a member comment', async () => {
    const { ws, url } = await setup();

    const res = await request(app)
      .post(url())
      .set(auth(ws.member.accessToken))
      .send({ body: '  Looks good  ' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      data: {
        body: 'Looks good',
        author: { id: ws.member.id, name: ws.member.name, isMember: true },
        edited: false,
      },
    });
  });

  it.each([
    ['a body of spaces only', '   '],
    ['a body of 5001 characters', 'a'.repeat(5001)],
  ])('returns 400 for %s', async (_label, body) => {
    const { ws, url } = await setup();

    const res = await request(app).post(url()).set(auth(ws.member.accessToken)).send({ body });

    expect(res.status).toBe(400);
    expect(await prisma.comment.count()).toBe(0);
  });
});

describe('GET /comments', () => {
  it('lists the oldest first, with meta.total', async () => {
    const { ws, task, url } = await setup();
    const at = (minutesAgo: number) => {
      const d = new Date(Date.now() - minutesAgo * MINUTE);
      return { createdAt: d, updatedAt: d };
    };
    // created out of order on purpose
    const middle = await createComment(task.id, ws.member.id, 'second', at(2));
    const newest = await createComment(task.id, ws.admin.id, 'third', at(1));
    const oldest = await createComment(task.id, ws.owner.id, 'first', at(3));

    const res = await request(app).get(url()).set(auth(ws.member.accessToken));

    expect(res.status).toBe(200);
    const body = res.body as ListBody;
    expect(body.data.map((c) => c.id)).toEqual([oldest.id, middle.id, newest.id]);
    expect(body.meta.total).toBe(3);
  });

  it('returns 404 TASK_NOT_FOUND for a task of workspace B through the URL of A', async () => {
    const a = await setup();
    const b = await setup();
    await prisma.membership.create({
      data: { userId: a.ws.member.id, workspaceId: b.ws.workspace.id, role: 'MEMBER' },
    });

    const res = await request(app)
      .get(`/api/workspaces/${a.ws.workspace.id}/tasks/${b.task.id}/comments`)
      .set(auth(a.ws.member.accessToken));

    expectError(res, 404, 'TASK_NOT_FOUND');
  });

  it('returns 404 for a taskId that is not a uuid', async () => {
    const { ws, url } = await setup();

    const res = await request(app).get(url('not-a-uuid')).set(auth(ws.member.accessToken));

    expectError(res, 404, 'TASK_NOT_FOUND');
  });

  it("shows 'Former member' for an author removed from the workspace", async () => {
    const { ws, task, url } = await setup();
    await createComment(task.id, ws.member.id, 'I was here');

    await request(app)
      .delete(`/api/workspaces/${ws.workspace.id}/members/${ws.member.id}`)
      .set(auth(ws.admin.accessToken))
      .expect(204);
    const res = await request(app).get(url()).set(auth(ws.owner.accessToken));

    expect(res.status).toBe(200);
    expect((res.body as ListBody).data[0]).toMatchObject({
      body: 'I was here',
      author: { id: ws.member.id, name: 'Former member', isMember: false },
    });
  });
});

describe('PATCH /comments/:commentId', () => {
  it('returns 404 COMMENT_NOT_FOUND for a comment of task X through the URL of task Y', async () => {
    const { ws, project, task, url } = await setup();
    const other = await createTask(ws.workspace.id, project.id, ws.owner.id);
    const comment = await createComment(task.id, ws.member.id);

    const res = await request(app)
      .patch(`${url(other.id)}/${comment.id}`)
      .set(auth(ws.member.accessToken))
      .send({ body: 'Hacked' });

    expectError(res, 404, 'COMMENT_NOT_FOUND');
  });

  it('lets the author edit and marks the comment as edited', async () => {
    const { ws, task, url } = await setup();
    // written a minute ago, so the edit is clearly later than EDIT_TOLERANCE_MS
    const past = new Date(Date.now() - MINUTE);
    const comment = await createComment(task.id, ws.member.id, 'Old', { createdAt: past, updatedAt: past });

    const res = await request(app)
      .patch(`${url()}/${comment.id}`)
      .set(auth(ws.member.accessToken))
      .send({ body: 'New' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { body: 'New', edited: true } });
  });

  it("returns 403 when the owner edits someone else's comment", async () => {
    const { ws, task, url } = await setup();
    const comment = await createComment(task.id, ws.member.id, 'Mine');

    const res = await request(app)
      .patch(`${url()}/${comment.id}`)
      .set(auth(ws.owner.accessToken))
      .send({ body: 'Changed by owner' });

    expect(res.status).toBe(403);
    const after = await prisma.comment.findUniqueOrThrow({ where: { id: comment.id } });
    expect(after.body).toBe('Mine');
  });
});

describe('DELETE /comments/:commentId', () => {
  it.each([
    ['a member deletes their own', 'member', 'member', 204],
    ["an admin deletes someone else's", 'member', 'admin', 204],
    ["a member deletes someone else's", 'admin', 'member', 403],
  ] as const)('%s → %i', async (_label, author, actor, expected) => {
    const { ws, task, url } = await setup();
    const comment = await createComment(task.id, ws[author].id);

    const res = await request(app).delete(`${url()}/${comment.id}`).set(auth(ws[actor].accessToken));

    expect(res.status).toBe(expected);
    expect(await prisma.comment.count()).toBe(expected === 204 ? 0 : 1);
  });
});

describe('archived project', () => {
  it.each([
    ['POST', 'post', ''],
    ['PATCH', 'patch', '/:id'],
    ['DELETE', 'delete', '/:id'],
  ] as const)('returns 409 PROJECT_ARCHIVED for %s', async (_label, method, path) => {
    const { ws, task, url } = await setup({ archivedAt: new Date() });
    // the actor is the author, so only the archive rule can stop them
    const comment = await createComment(task.id, ws.member.id);

    const target = `${url()}${path.replace(':id', comment.id)}`;

    const res = await request(app)[method](target)
      .set(auth(ws.member.accessToken))
      .send({ body: 'Text' });

    expectError(res, 409, 'PROJECT_ARCHIVED');
  });
});
