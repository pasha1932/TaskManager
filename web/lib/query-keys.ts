export type ProjectStatus = "active" | "archived" | "all";
export type ProjectFilters = { status: ProjectStatus; q: string; page: number };
export const qk = {
  workspaces: () => ["workspaces"] as const,
  workspace: (id: string) => ["workspaces", id] as const,
  projects: (wsId: string, filters: ProjectFilters) =>
    ["workspaces", wsId, "projects", filters] as const,
  project: (wsId: string, id: string) =>
    ["workspaces", wsId, "projects", id] as const,
  tasks: (wsId: string, filters: TaskFilters) =>
    ["workspaces", wsId, "tasks", filters] as const,
  task: (wsId: string, id: string) =>
    ["workspaces", wsId, "tasks", id] as const,
  members: (wsId: string) => ["workspaces", wsId, "members"] as const,
  comments: (wsId: string, taskId: string) => ['workspaces', wsId, 'tasks', taskId, 'comments'] as const,
  taskHistory: (wsId: string, taskId: string) => ['workspaces', wsId, 'tasks', taskId, 'history'] as const,
};

export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type TaskSort = "-createdAt" | "dueDate" | "-priority" | "title";

export type TaskFilters = {
  q: string;
  status: TaskStatus[];
  priority: TaskPriority[];
  assigneeId: string;
  overdue: boolean;
  sort: TaskSort;
  page: number;
  projectId: string;
};
