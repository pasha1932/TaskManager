import type { Comment, Role, Task } from '../generated/prisma/client.js';

export type Action =
  | 'workspace:update'
  | 'workspace:delete'
  | 'workspace:transferOwnership'
  | 'member:invite' // Admin: only role MEMBER (service)
  | 'invitation:read'
  | 'invitation:revoke'
  | 'member:changeRole' // Owner: not his own role (service)
  | 'member:remove' // Owner: not himself; Admin: only MEMBERs (service)
  | 'project:create'
  | 'project:update'
  | 'project:archive'
  | 'project:delete'
  | 'task:create'
  | 'task:update'
  | 'task:deleteAny' // a Member deletes only his own task (service)
  | 'comment:create'
  | 'comment:deleteAny' // an author deletes his own comment (service)
  | 'audit:read';

const ALL: Role[] = ['OWNER', 'ADMIN', 'MEMBER'];
const MANAGERS: Role[] = ['OWNER', 'ADMIN'];
const OWNER_ONLY: Role[] = ['OWNER'];

const PERMISSIONS: Record<Action, Role[]> = {
  'workspace:update': MANAGERS,
  'workspace:delete': OWNER_ONLY,
  'workspace:transferOwnership': OWNER_ONLY,

  'member:invite': MANAGERS,
  'invitation:read': MANAGERS,
  'invitation:revoke': MANAGERS,
  'member:changeRole': OWNER_ONLY,
  'member:remove': MANAGERS,

  'project:create': MANAGERS,
  'project:update': MANAGERS,
  'project:archive': MANAGERS,
  'project:delete': OWNER_ONLY,

  'task:create': ALL,
  'task:update': ALL,
  'task:deleteAny': MANAGERS,

  'comment:create': ALL,
  'comment:deleteAny': MANAGERS,

  'audit:read': MANAGERS,
};

export function can(role: Role, action: Action): boolean {
  return PERMISSIONS[action].includes(role);
}

export function canDeleteTask(role: Role, userId: string, task: Pick<Task, 'createdById'>): boolean {
  return can(role, 'task:deleteAny') || task.createdById === userId
}

export function canDeleteComment(role: Role, userId: string, comment: Pick<Comment, 'authorId'>): boolean {
  return can(role, 'comment:deleteAny') || comment.authorId === userId
}

export function canManageMember(actorRole: Role, targetRole: Role): boolean {
  if (actorRole === 'OWNER') return targetRole !== 'OWNER';
  if (actorRole === 'ADMIN') return targetRole === 'MEMBER';
  return false;
}