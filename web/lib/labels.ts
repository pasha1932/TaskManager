import type { TaskPriority, TaskStatus } from "./query-keys";

export const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  DONE: 'Done',
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', URGENT: 'Urgent',
};

export const statusLabel = (v: unknown) => STATUS_LABEL[v as TaskStatus] ?? String(v);
export const priorityLabel = (v: unknown) => PRIORITY_LABEL[v as TaskPriority] ?? String(v);
