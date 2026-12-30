import { describe, expect, it } from 'vitest';
import type { Role } from '../generated/prisma/client.js';
import {
  type Action,
  can,
  canDeleteComment,
  canDeleteTask,
  canManageMember,
} from './permissions.js';

describe('can', () => {
  // Every action from the matrix in docs/requirements.md, for all three roles.
  it.each<[Role, Action, boolean]>([
    // Edit workspace: Owner, Admin
    ['OWNER', 'workspace:update', true],
    ['ADMIN', 'workspace:update', true],
    ['MEMBER', 'workspace:update', false],
    // Delete workspace: Owner only
    ['OWNER', 'workspace:delete', true],
    ['ADMIN', 'workspace:delete', false],
    ['MEMBER', 'workspace:delete', false],
    // Transfer ownership: Owner only
    ['OWNER', 'workspace:transferOwnership', true],
    ['ADMIN', 'workspace:transferOwnership', false],
    ['MEMBER', 'workspace:transferOwnership', false],

    // Invite a member: Owner, Admin (Admin only as MEMBER, see canManageMember)
    ['OWNER', 'member:invite', true],
    ['ADMIN', 'member:invite', true],
    ['MEMBER', 'member:invite', false],
    // List / revoke invitations: Owner, Admin
    ['OWNER', 'invitation:read', true],
    ['ADMIN', 'invitation:read', true],
    ['MEMBER', 'invitation:read', false],
    ['OWNER', 'invitation:revoke', true],
    ['ADMIN', 'invitation:revoke', true],
    ['MEMBER', 'invitation:revoke', false],
    // Change a role: Owner only
    ['OWNER', 'member:changeRole', true],
    ['ADMIN', 'member:changeRole', false],
    ['MEMBER', 'member:changeRole', false],
    // Remove a member: Owner, Admin
    ['OWNER', 'member:remove', true],
    ['ADMIN', 'member:remove', true],
    ['MEMBER', 'member:remove', false],

    // Create / edit a project: Owner, Admin
    ['OWNER', 'project:create', true],
    ['ADMIN', 'project:create', true],
    ['MEMBER', 'project:create', false],
    ['OWNER', 'project:update', true],
    ['ADMIN', 'project:update', true],
    ['MEMBER', 'project:update', false],
    // Archive a project: Owner, Admin
    ['OWNER', 'project:archive', true],
    ['ADMIN', 'project:archive', true],
    ['MEMBER', 'project:archive', false],
    // Delete a project: Owner only
    ['OWNER', 'project:delete', true],
    ['ADMIN', 'project:delete', false],
    ['MEMBER', 'project:delete', false],

    // Create a task, change status: everyone
    ['OWNER', 'task:create', true],
    ['ADMIN', 'task:create', true],
    ['MEMBER', 'task:create', true],
    ['OWNER', 'task:update', true],
    ['ADMIN', 'task:update', true],
    ['MEMBER', 'task:update', true],
    // Delete any task: Owner, Admin (a Member only his own, see canDeleteTask)
    ['OWNER', 'task:deleteAny', true],
    ['ADMIN', 'task:deleteAny', true],
    ['MEMBER', 'task:deleteAny', false],

    // Comment: everyone
    ['OWNER', 'comment:create', true],
    ['ADMIN', 'comment:create', true],
    ['MEMBER', 'comment:create', true],
    // Delete someone else's comment: Owner, Admin
    ['OWNER', 'comment:deleteAny', true],
    ['ADMIN', 'comment:deleteAny', true],
    ['MEMBER', 'comment:deleteAny', false],

    // Audit log: Owner, Admin
    ['OWNER', 'audit:read', true],
    ['ADMIN', 'audit:read', true],
    ['MEMBER', 'audit:read', false],
  ])('%s → %s = %s', (role, action, expected) => {
    expect(can(role, action)).toBe(expected);
  });
});

describe('canDeleteTask', () => {
  const task = { createdById: 'author' };

  it('lets a Member delete his own task', () => {
    expect(canDeleteTask('MEMBER', 'author', task)).toBe(true);
  });

  it("does not let a Member delete someone else's task", () => {
    expect(canDeleteTask('MEMBER', 'someone-else', task)).toBe(false);
  });

  it.each<Role>(['OWNER', 'ADMIN'])("lets %s delete someone else's task", (role) => {
    expect(canDeleteTask(role, 'someone-else', task)).toBe(true);
  });
});

describe('canDeleteComment', () => {
  const comment = { authorId: 'author' };

  it('lets a Member delete his own comment', () => {
    expect(canDeleteComment('MEMBER', 'author', comment)).toBe(true);
  });

  it("does not let a Member delete someone else's comment", () => {
    expect(canDeleteComment('MEMBER', 'someone-else', comment)).toBe(false);
  });

  it.each<Role>(['OWNER', 'ADMIN'])("lets %s delete someone else's comment", (role) => {
    expect(canDeleteComment(role, 'someone-else', comment)).toBe(true);
  });
});

describe('canManageMember', () => {
  // All 9 actor × target combinations.
  it.each<[Role, Role, boolean]>([
    ['OWNER', 'OWNER', false],
    ['OWNER', 'ADMIN', true],
    ['OWNER', 'MEMBER', true],
    ['ADMIN', 'OWNER', false],
    ['ADMIN', 'ADMIN', false],
    ['ADMIN', 'MEMBER', true],
    ['MEMBER', 'OWNER', false],
    ['MEMBER', 'ADMIN', false],
    ['MEMBER', 'MEMBER', false],
  ])('%s → %s = %s', (actor, target, expected) => {
    expect(canManageMember(actor, target)).toBe(expected);
  });
});
