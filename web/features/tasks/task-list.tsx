"use client";

import { useEffect, useState } from "react";
import { useProject, useProjects } from "../projects/api";
import { useCurrentWorkspace } from "../workspaces/current-workspace";
import {
  useDeleteTask,
  useMembers,
  useTasks,
  useUpdateTaskStatus,
  type Task,
} from "./api";
import {
  PRIORITIES,
  SORTS,
  STATUSES,
  useTaskFilters,
} from "./use-task-filters";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { TaskPriority, TaskSort, TaskStatus } from "@/lib/query-keys";
import { formatDue, initials, isOverdue } from "@/lib/format";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TaskFormDialog } from "./task-form-dialog";
import { useAuth } from "@/lib/auth/auth-provider";
import { canDeleteTask } from "@/lib/permissions";
import { messageFor } from "@/lib/api/error-messages";
import { toast } from "sonner";
import { isApiError } from "@/lib/api/error";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/labels";

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value];
}

const chip = (on: boolean) =>
  `rounded-full px-3 py-1 text-xs ${on ? "bg-blue-600 text-white" : "bg-gray-100 hover:bg-gray-200"}`;

export function TaskList({ projectId }: { projectId?: string }) {
  const ws = useCurrentWorkspace();
  const { filters, setFilter, resetFilters, isFiltered } =
    useTaskFilters(projectId);
  const { data, isPending, isError, refetch, isPlaceholderData } = useTasks(
    ws.id,
    filters,
  );
  const members = useMembers(ws.id);
  const projects = useProjects(ws.id, { status: "all", q: "", page: 1 });

  const [search, setSearch] = useState(filters.q);
  const debouncedSearch = useDebouncedValue(search);
  const project = useProject(ws.id, projectId);
  const readOnly = Boolean(project.data?.archivedAt);
  const [dialog, setDialog] = useState<{ task?: Task } | null>(null);
  useEffect(() => {
    if (debouncedSearch.trim() !== filters.q)
      setFilter({ q: debouncedSearch.trim() });
  }, [debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Tasks</h2>
        {readOnly && (
          <p className="mb-4 rounded bg-yellow-50 p-3 text-sm text-yellow-800">
            This project is archived. Tasks are read-only.
          </p>
        )}
        {!readOnly && (
          <Button className="w-auto" onClick={() => setDialog({})}>
            New task
          </Button>
        )}
      </div>
      <div className="mb-4 space-y-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tasks…"
          className="w-full max-w-sm rounded-md border px-3 py-2"
        />

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">Status:</span>
          {STATUSES.map((s) => (
            <button
              key={s}
              className={chip(filters.status.includes(s))}
              onClick={() => setFilter({ status: toggle(filters.status, s) })}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>

        {/* Priority — так само, з PRIORITIES і filters.priority */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">Priority:</span>
          {PRIORITIES.map((p) => (
            <button
              key={p}
              className={chip(filters.priority.includes(p))}
              onClick={() =>
                setFilter({ priority: toggle(filters.priority, p) })
              }
            >
              {PRIORITY_LABEL[p]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={filters.assigneeId}
            onChange={(e) => setFilter({ assigneeId: e.target.value })}
            className="rounded-md border px-2 py-1 text-sm"
          >
            <option value="">Anyone</option>
            <option value="me">Me</option>
            <option value="none">Unassigned</option>
            {members.data?.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </select>

          {!projectId && (
            <select
              value={filters.projectId}
              onChange={(e) => setFilter({ projectId: e.target.value })}
              className="rounded-md border px-2 py-1 text-sm"
            >
              <option value="">All projects</option>
              {projects.data?.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              checked={filters.overdue}
              onChange={(e) => setFilter({ overdue: e.target.checked })}
            />
            Overdue only
          </label>

          <select
            value={filters.sort}
            onChange={(e) => setFilter({ sort: e.target.value as TaskSort })}
            className="rounded-md border px-2 py-1 text-sm"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          {isFiltered && (
            <button
              onClick={resetFilters}
              className="text-sm text-blue-600 underline"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {isPending ? (
        <ul className="space-y-2">
          {[1, 2, 3].map((i) => (
            <li key={i} className="h-16 animate-pulse rounded bg-gray-200" />
          ))}
        </ul>
      ) : isError ? (
        <div className="text-sm text-red-600">
          Couldn&apos;t load tasks.{" "}
          <button className="underline" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      ) : data.data.length === 0 ? (
        isFiltered ? (
          <p>
            No tasks match your filters.{" "}
            <button onClick={resetFilters} className="underline">
              Reset
            </button>
          </p>
        ) : (
          <p className="text-gray-500">No tasks yet</p>
        )
      ) : (
        <>
          <ul className={isPlaceholderData ? "opacity-50" : ""}>
            {data.data.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                wsId={ws.id}
                showProject={!projectId}
                onEdit={() => setDialog({ task: t })}
                readOnly={readOnly}
              />
            ))}
          </ul>
          <div className="mt-4 flex items-center gap-4">
            <button
              disabled={filters.page <= 1}
              onClick={() => setFilter({ page: filters.page - 1 })}
              className="disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-sm">
              Page {data.meta.page} of {Math.max(1, data.meta.totalPages)}
            </span>
            <button
              disabled={filters.page >= data.meta.totalPages}
              onClick={() => setFilter({ page: data.meta.page + 1 })}
              className="disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </>
      )}
      {dialog && (
        <TaskFormDialog
          wsId={ws.id}
          task={dialog.task}
          fixedProjectId={projectId}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  LOW: "bg-gray-100 text-gray-600",
  MEDIUM: "bg-blue-100 text-blue-700",
  HIGH: "bg-orange-100 text-orange-700",
  URGENT: "bg-red-100 text-red-700",
};

function TaskRow({
  task,
  wsId,
  showProject,
  onEdit,
  readOnly,
}: {
  task: Task;
  wsId: string;
  showProject: boolean;
  onEdit: () => void;
  readOnly: boolean;
}) {
  const ws = useCurrentWorkspace();
  const { state } = useAuth();
  const updateStatus = useUpdateTaskStatus(wsId);
  const remove = useDeleteTask(wsId);

  const userId = state.status === "authenticated" ? state.user.id : "";
  const canDelete = !readOnly && canDeleteTask(ws.role, userId, task);

  async function onDelete() {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`))
      return;
    try {
      await remove.mutateAsync(task.id);
      toast.success("Task deleted");
    } catch (e) {
      toast.error(messageFor(isApiError(e) ? e.code : "NETWORK_ERROR"));
    }
  }
  const done = task.status === "DONE";
  const overdue = isOverdue(task);

  return (
    <li className="flex items-center gap-3 border-b py-2">
      <select
        value={task.status}
        disabled={readOnly}
        onChange={(e) =>
          updateStatus.mutate({
            id: task.id,
            status: e.target.value as TaskStatus,
          })
        }
        className="w-28 rounded border px-1 py-0.5 text-xs disabled:opacity-60"
        aria-label="Status"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      <Link
        href={`/w/${wsId}/tasks/${task.id}`}
        className={`flex-1 truncate hover:underline ${done ? "text-gray-400 line-through" : ""}`}
      >
        {task.title}
      </Link>
      {showProject && (
        <span className="text-xs text-gray-500">{task.project.name}</span>
      )}
      <span className={`rounded px-2 text-xs ${PRIORITY_STYLE[task.priority]}`}>
        {PRIORITY_LABEL[task.priority]}
      </span>
      <span
        title={task.assignee?.name}
        className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-200 text-xs"
      >
        {task.assignee ? initials(task.assignee.name) : "—"}
      </span>
      <span
        className={`w-40 text-right text-xs ${overdue ? "font-medium text-red-600" : "text-gray-500"}`}
      >
        {task.dueDate ? formatDue(task.dueDate) : "—"}
      </span>

      {!readOnly && (
        <div className="flex gap-2">
          <button
            onClick={onEdit}
            className="text-xs text-blue-600 hover:underline"
          >
            Edit
          </button>
          {canDelete && (
            <button
              onClick={onDelete}
              disabled={remove.isPending}
              className="text-xs text-red-600 hover:underline"
            >
              Delete
            </button>
          )}
        </div>
      )}
    </li>
  );
}
