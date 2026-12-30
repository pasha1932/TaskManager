import { randomUUID } from "node:crypto";
import { prisma } from "../src/shared/db.js";
import type {Express} from 'express';
import type {RegisterInput} from '../src/modules/auth/auth.schemas.js';
import request from 'supertest';
import { Role } from "../src/generated/prisma/enums.js";
import { signAccessToken } from "../src/modules/auth/tokens.js";
import { Prisma } from "../src/generated/prisma/client.js";
 

export async function resetDb() {
  await prisma.$executeRawUnsafe('TRUNCATE users, workspaces, invitations, memberships, refresh_tokens, projects, tasks, comments, audit_events RESTART IDENTITY CASCADE');
}

export async function registerUser(app: Express, overrides: Partial<RegisterInput> = {}) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email: `user-${randomUUID()}@test.com`, password: 'secret123', name: 'Test', ...overrides });
  const body = res.body as { user:{ id: string; email: string; name: string } ; accessToken: string };
  return { user: body.user, accessToken: body.accessToken, cookie: res.headers['set-cookie'] };
}

export async function createWorkspace(userId: string, role: Role = 'OWNER') {
  return prisma.workspace.create({
    data: {
      name: 'Test workspace',
      memberships: { create: { userId, role } },
    },
  });
}

async function createUserWithToken() {
  const user = await prisma.user.create({
    data: { email: `user-${randomUUID()}@test.com`, name: 'Test', passwordHash: 'not-a-real-hash' },
  });
  return { ...user, accessToken: signAccessToken(user.id) };
}

export async function createWorkspaceWith() {
  const [owner, admin, member] = await Promise.all([
    createUserWithToken(), createUserWithToken(), createUserWithToken(),
  ]);
  const workspace = await prisma.workspace.create({
    data: {
      name: 'Test workspace',
      memberships: {
        create: [
          { userId: owner.id, role: 'OWNER' },
          { userId: admin.id, role: 'ADMIN' },
          { userId: member.id, role: 'MEMBER' },
        ],
      },
    },
  });
  return { workspace, owner, admin, member };
}

export const createOutsider = createUserWithToken;

export async function createProject(
  workspaceId: string,
  overrides: Partial<Prisma.ProjectUncheckedCreateInput> = {},
) {
  return prisma.project.create({
    data: { workspaceId, name: 'Test project', ...overrides },
  });
}
export async function createTask(
  workspaceId: string,
  projectId: string,
  createdById: string,
  overrides: Partial<Prisma.TaskUncheckedCreateInput> = {},
) {
  return prisma.task.create({
    data: { workspaceId, projectId, createdById, title: 'Test task', ...overrides },
  });
}

export async function createComment(
  taskId: string,
  authorId: string,
  body = 'Test comment',
  overrides: Partial<Prisma.CommentUncheckedCreateInput> = {},
) {
  return prisma.comment.create({ data: { taskId, authorId, body, ...overrides } });
}
