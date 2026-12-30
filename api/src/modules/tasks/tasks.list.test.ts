import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Prisma } from '../../generated/prisma/client.js';
import { createProject, createTask, createWorkspaceWith, resetDb } from '../../../test/helpers.js';
import { createApp } from '../../app.js';
import { prisma } from '../../shared/db.js';

let app: Express;

beforeEach(async () => {
  await resetDb();
  app = createApp();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type Ws = Awaited<ReturnType<typeof createWorkspaceWith>>;
type ListBody = {
  data: {
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    assignee: { id: string } | null;
  }[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

const DAY = 24 * 60 * 60 * 1000;

/** A workspace with one project; `list(query)` calls GET /tasks as the member. */
async function setup() {
  const ws = await createWorkspaceWith();
  const project = await createProject(ws.workspace.id);
  const add = (overrides: Partial<Prisma.TaskUncheckedCreateInput> = {}) =>
    createTask(ws.workspace.id, project.id, ws.owner.id, overrides);
  const list = async (query: string, token = ws.member.accessToken) => {
    const res = await request(app)
      .get(`/api/workspaces/${ws.workspace.id}/tasks${query}`)
      .set(auth(token));
    return { status: res.status, body: res.body as ListBody };
  };
  return { ws, project, add, list };
}

/** Creates `count` tasks in one statement, so they all share the same createdAt. */
async function addMany(ws: Ws, projectId: string, count: number, extra: object = {}) {
  await prisma.task.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      workspaceId: ws.workspace.id,
      projectId,
      createdById: ws.owner.id,
      title: `Task ${i + 1}`,
      ...extra,
    })),
  });
}

const ids = (body: ListBody) => body.data.map((t) => t.id);

describe('pagination', () => {
  it('returns the first page with correct meta', async () => {
    const { ws, project, list } = await setup();
    await addMany(ws, project.id, 25);

    const { status, body } = await list('?limit=10');

    expect(status).toBe(200);
    expect(body.data).toHaveLength(10);
    expect(body.meta).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3 });
  });

  it('gives 25 unique tasks across 3 pages when all sort keys are equal', async () => {
    const { ws, project, list } = await setup();
    // same dueDate AND same createdAt (one INSERT): only the id tie-breaker keeps the order stable
    await addMany(ws, project.id, 25, { dueDate: new Date('2026-12-31T12:00:00Z') });

    const pages = await Promise.all([1, 2, 3].map((p) => list(`?sort=dueDate&limit=10&page=${p}`)));
    const all = pages.flatMap((p) => ids(p.body));

    expect(all).toHaveLength(25);
    expect(new Set(all).size).toBe(25);
  });

  it('returns 200 with an empty page past the end', async () => {
    const { ws, project, list } = await setup();
    await addMany(ws, project.id, 25);

    const { status, body } = await list('?page=4&limit=10');

    expect(status).toBe(200);
    expect(body.data).toEqual([]);
    expect(body.meta).toMatchObject({ page: 4, total: 25, totalPages: 3 });
  });

  it.each(['?limit=101', '?page=0', '?limit=abc'])('returns 400 for %s', async (query) => {
    const { list } = await setup();

    const { status } = await list(query);

    expect(status).toBe(400);
  });
});

describe('filters', () => {
  it('searches title and description case-insensitively with q', async () => {
    const { add, list } = await setup();
    const fix = await add({ title: 'Fix login' });
    await add({ title: 'Signup' });
    const form = await add({ title: 'Auth page', description: 'Build the login form' });

    const { body } = await list('?q=LOGIN');

    expect(ids(body).sort()).toEqual([fix.id, form.id].sort());
  });

  it('filters by several statuses at once', async () => {
    const { add, list } = await setup();
    await add({ status: 'TODO' });
    await add({ status: 'IN_PROGRESS' });
    await add({ status: 'IN_REVIEW' });
    await add({ status: 'DONE' });

    const { body } = await list('?status=TODO,IN_PROGRESS');

    expect(body.data.map((t) => t.status).sort()).toEqual(['IN_PROGRESS', 'TODO']);
  });

  it('returns only my tasks for assigneeId=me and only unassigned for assigneeId=none', async () => {
    const { ws, add, list } = await setup();
    const mine = await add({ assigneeId: ws.member.id });
    await add({ assigneeId: ws.admin.id });
    const unassigned = await add({ assigneeId: null });

    const me = await list('?assigneeId=me');
    const none = await list('?assigneeId=none');

    expect(ids(me.body)).toEqual([mine.id]);
    expect(ids(none.body)).toEqual([unassigned.id]);
  });

  it('returns overdue tasks that are not DONE', async () => {
    const { add, list } = await setup();
    const past = new Date(Date.now() - DAY);
    const overdue = await add({ dueDate: past, status: 'IN_PROGRESS' });
    await add({ dueDate: past, status: 'DONE' }); // late but finished
    await add({ dueDate: new Date(Date.now() + DAY) }); // not due yet
    await add({ dueDate: null }); // no deadline

    const { body } = await list('?overdue=true');

    expect(ids(body)).toEqual([overdue.id]);
  });
});

describe('sorting', () => {
  it('puts URGENT first with sort=-priority', async () => {
    const { add, list } = await setup();
    for (const priority of ['LOW', 'URGENT', 'MEDIUM', 'HIGH'] as const) await add({ priority });

    const { body } = await list('?sort=-priority');

    expect(body.data.map((t) => t.priority)).toEqual(['URGENT', 'HIGH', 'MEDIUM', 'LOW']);
  });

  it('puts tasks without a deadline last with sort=dueDate', async () => {
    const { add, list } = await setup();
    const none = await add({ dueDate: null });
    const later = await add({ dueDate: new Date('2027-01-02T00:00:00Z') });
    const sooner = await add({ dueDate: new Date('2027-01-01T00:00:00Z') });

    const { body } = await list('?sort=dueDate');

    expect(ids(body)).toEqual([sooner.id, later.id, none.id]);
  });

  it('returns 400 for a field that is not in the allow-list', async () => {
    const { list } = await setup();

    const { status } = await list('?sort=passwordHash');

    expect(status).toBe(400);
  });
});

describe('workspace isolation', () => {
  it('never shows tasks of workspace B in the list of A, whatever the filter', async () => {
    const a = await setup();
    const b = await setup();
    // the user is a member of both, and B's tasks look exactly like A's
    await prisma.membership.create({
      data: { userId: a.ws.member.id, workspaceId: b.ws.workspace.id, role: 'MEMBER' },
    });
    const sameShape = {
      title: 'Fix login',
      status: 'TODO' as const,
      assigneeId: a.ws.member.id,
      dueDate: new Date(Date.now() - DAY),
    };
    await a.add(sameShape);
    const bTasks = await Promise.all([b.add(sameShape), b.add(sameShape)]);
    const bIds = new Set(bTasks.map((t) => t.id));

    const queries = [
      '',
      '?q=login',
      '?status=TODO',
      '?assigneeId=me',
      `?assigneeId=${a.ws.member.id}`,
      '?overdue=true',
      `?projectId=${b.project.id}`,
      '?sort=dueDate&limit=100',
    ];
    for (const query of queries) {
      const { status, body } = await a.list(query);
      expect(status, query).toBe(200);
      expect(ids(body).filter((id) => bIds.has(id)), query).toEqual([]);
    }
  });
});
