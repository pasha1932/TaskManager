import { type Comment } from "../../generated/prisma/client.js";
import { prisma } from "../../shared/db.js";
import { AppError, ForbiddenError } from "../../shared/errors.js";
import { orNotFound } from "../../shared/not-found.js";
import { paginate, type PaginationQuery, toSkipTake } from "../../shared/pagination.js";
import { canDeleteComment } from "../../shared/permissions.js";
import type { CurrentMembership } from "../../types/express.js";
import { type LoadedTask } from "../tasks/tasks.service.js";
import { type UpdateCommentInput, type CreateCommentInput } from "./comments.schemas.js";

const EDIT_TOLERANCE_MS = 1000;
const withAuthor = (workspaceId: string) => ({
  author: {
    select: {
      id: true,
      name: true,
      memberships: { where: { workspaceId }, select: { id: true } },
    },
  },
}) as const;

type CommentWithAuthor = Comment & {
  author: { id: string; name: string; memberships: { id: string }[] };
};

function toCommentDto(c: CommentWithAuthor) {
  const isMember = c.author.memberships.length > 0;
  return {
    id: c.id,
    body: c.body,
    author: { id: c.author.id, name: isMember ? c.author.name : 'Former member', isMember },  
    edited: c.updatedAt.getTime() - c.createdAt.getTime() > EDIT_TOLERANCE_MS,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

async function getCommentOrThrow(task: LoadedTask, commentId: string) {
  return orNotFound(
    await prisma.comment.findFirst({ where: { id: commentId, taskId: task.id } }),
    'COMMENT_NOT_FOUND',
  );
}

export async function listComments(task: LoadedTask, { page, limit }: PaginationQuery) {
  const where = { taskId: task.id };
  const [rows, total] = await prisma.$transaction([
    prisma.comment.findMany({
      where,
      include: withAuthor(task.workspaceId),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      ...toSkipTake({ page, limit }),
    }),
    prisma.comment.count({ where }),
  ]);
  return paginate(rows.map(toCommentDto), total, { page, limit });
}

export async function createComment(task: LoadedTask, authorId: string, { body }: CreateCommentInput) {
  if (task.project.archivedAt) throw new AppError(409, 'PROJECT_ARCHIVED', 'Project is archived');
  const comment = await prisma.comment.create({
    data: { taskId: task.id, authorId, body },
    include: withAuthor(task.workspaceId),
  });
  return toCommentDto(comment);
}

export async function updateComment(task: LoadedTask, userId: string, commentId: string, { body }: UpdateCommentInput) {
  const comment = await getCommentOrThrow(task, commentId);
  if (comment.authorId !== userId) throw new ForbiddenError();
  if (task.project.archivedAt) throw new AppError(409, 'PROJECT_ARCHIVED', 'Project is archived');

  const updated = await prisma.comment.update({
    where: { id: commentId },
    data: { body },
    include: withAuthor(task.workspaceId),
  });
  return toCommentDto(updated);
}

export async function deleteComment(task: LoadedTask, membership: CurrentMembership, commentId: string) {
  const comment = await getCommentOrThrow(task, commentId);
  if (!canDeleteComment(membership.role, membership.userId, comment)) throw new ForbiddenError();
  if (task.project.archivedAt) throw new AppError(409, 'PROJECT_ARCHIVED', 'Project is archived');
  await prisma.comment.delete({ where: { id: commentId } });
}
