import type { Role } from '@/features/workspaces/api';

export type ClientAction = 'project:create' | 'project:update' | 'project:archive' | 'project:delete' | 'task:deleteAny' | 'comment:deleteAny';

const MANAGERS: Role[] = ['OWNER', 'ADMIN'];

const PERMISSIONS: Record<ClientAction, Role[]> = {
  'project:create': MANAGERS,
  'project:update': MANAGERS,
  'project:archive': MANAGERS,
  'project:delete': ['OWNER'],
  'task:deleteAny': MANAGERS,
  'comment:deleteAny': MANAGERS
};

export function canClient(role: Role, action: ClientAction) {
  return PERMISSIONS[action].includes(role);
}

export function canDeleteTask(role: Role, userId: string, task: { createdById: string }) {
  return canClient(role, 'task:deleteAny') || task.createdById === userId;
}

export function canDeleteComment(role: Role, userId: string, comment: { author: { id: string } }) {
  return canClient(role, 'comment:deleteAny') || comment.author.id === userId;
}
