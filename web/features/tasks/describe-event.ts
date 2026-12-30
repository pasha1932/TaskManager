import { priorityLabel, statusLabel } from "@/lib/labels";
import type { AuditEvent, TaskChange } from "./api";
import { formatDue } from "@/lib/format";

type MembersById = Record<string, string>;

function describeChange(field: string, { from, to }: TaskChange, members: MembersById): string | null {
  const name = (id: unknown) => members[String(id)] ?? 'a former member';

  switch (field) {
    case 'status':
      return `changed status from ${statusLabel(from)} to ${statusLabel(to)}`;
    case 'priority':
      return `changed priority from ${priorityLabel(from)} to ${priorityLabel(to)}`;
    case 'assigneeId':
      if (!from && to) return `assigned ${name(to)}`;
      if (from && !to) return `unassigned ${name(from)}`;
      return `reassigned from ${name(from)} to ${name(to)}`;
    case 'dueDate':
      return to ? `set the due date to ${formatDue(String(to))}` : 'removed the due date';
    case 'title':
      return `renamed the task to "${String(to)}"`;
    default:
      return null;
  }
}

export function describeEvent(event: AuditEvent, members: MembersById = {}): string {
  const actor = event.actor.name;

  switch (event.action) {
    case 'task.created':
      return `${actor} created the task`;
    case 'task.updated': {
      const changes = (event.data ?? {}) as Record<string, TaskChange>;
      const parts = Object.entries(changes)
        .map(([field, change]) => describeChange(field, change, members))
        .filter((p): p is string => p !== null);
      return parts.length ? `${actor} ${parts.join(', ')}` : `${actor} made a change`;
    }
    default:
      return `${actor} made a change`;
  }
}
