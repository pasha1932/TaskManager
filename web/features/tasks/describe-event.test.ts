import { describe, expect, it } from 'vitest';
import { describeEvent } from './describe-event';
import type { AuditEvent } from './api';

const ev = (action: string, data: unknown = {}): AuditEvent => ({
  id: '1', action, entityType: 'task', entityId: 't1', data,
  actor: { id: 'u1', name: 'Olia' }, createdAt: '2026-12-29T12:00:00.000Z',
});
const updated = (data: unknown) => ev('task.updated', data);
const members = { u1: 'Olia', u2: 'Ihor' };

describe('describeEvent', () => {
  it('task.created', () => {
    expect(describeEvent(ev('task.created', { title: 'X' }))).toBe('Olia created the task');
  });

  it('status — human labels, not enum values', () => {
    expect(describeEvent(updated({ status: { from: 'TODO', to: 'DONE' } })))
      .toBe('Olia changed status from To do to Done');
  });

  it('priority', () => {
    expect(describeEvent(updated({ priority: { from: 'MEDIUM', to: 'HIGH' } })))
      .toBe('Olia changed priority from Medium to High');
  });

  it('assigned', () => {
    expect(describeEvent(updated({ assigneeId: { from: null, to: 'u2' } }), members))
      .toBe('Olia assigned Ihor');
  });

  it('unassigned', () => {
    expect(describeEvent(updated({ assigneeId: { from: 'u2', to: null } }), members))
      .toBe('Olia unassigned Ihor');
  });

  it('reassigned', () => {
    expect(describeEvent(updated({ assigneeId: { from: 'u1', to: 'u2' } }), members))
      .toBe('Olia reassigned from Olia to Ihor');
  });

  it('assignee not found → a former member', () => {
    expect(describeEvent(updated({ assigneeId: { from: null, to: 'gone' } }), members))
      .toBe('Olia assigned a former member');
  });

  it('due date set', () => {
    // the exact date text depends on the locale → check only the start
    expect(describeEvent(updated({ dueDate: { from: null, to: '2026-12-31T16:00:00.000Z' } })))
      .toMatch(/^Olia set the due date to \S/);
  });

  it('due date removed', () => {
    expect(describeEvent(updated({ dueDate: { from: '2026-12-31T16:00:00.000Z', to: null } })))
      .toBe('Olia removed the due date');
  });

  it('renamed', () => {
    expect(describeEvent(updated({ title: { from: 'Old', to: 'New title' } })))
      .toBe('Olia renamed the task to "New title"');
  });

  it('several fields → one sentence', () => {
    expect(describeEvent(updated({
      status: { from: 'TODO', to: 'IN_PROGRESS' },
      title: { from: 'A', to: 'B' },
    }))).toBe('Olia changed status from To do to In progress, renamed the task to "B"');
  });

  it('unknown status value → shown as is, no "undefined"', () => {
    expect(describeEvent(updated({ status: { from: 'TODO', to: 'BLOCKED' } })))
      .toBe('Olia changed status from To do to BLOCKED');
  });

  it('unknown action → made a change', () => {
    expect(describeEvent(ev('task.teleported'))).toBe('Olia made a change');
  });

  it('only unknown fields → made a change', () => {
    expect(describeEvent(updated({ color: { from: 'red', to: 'blue' } }))).toBe('Olia made a change');
  });

  it('empty data → made a change', () => {
    expect(describeEvent(updated(null))).toBe('Olia made a change');
  });
});
