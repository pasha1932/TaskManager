"use client";

import { toApiDate, toInputDate } from "@/lib/dates";
import { canDeleteTask } from "@/lib/permissions";
import { useCurrentWorkspace } from "../workspaces/current-workspace";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/auth-provider";
import {
  useDeleteTask,
  useMembers,
  useTask,
  useUpdateTask,
  type UpdateTaskBody,
} from "./api";
import { toast } from "sonner";
import { messageFor } from "@/lib/api/error-messages";
import { isApiError } from "@/lib/api/error";
import Link from "next/link";
import { InlineEdit } from "./inline-edit";
import { PRIORITIES, STATUSES } from "./use-task-filters";
import type { TaskPriority, TaskStatus } from "@/lib/query-keys";
import { CommentThread } from "../comments/comment-thread";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/labels";
import { useState } from "react";
import { useComments } from "../comments/api";
import { TaskHistory } from "./task-history";

const label = "text-xs uppercase text-gray-500";
const control = "w-full rounded border px-2 py-1 text-sm disabled:opacity-60";

export function TaskDetails({ taskId }: { taskId: string }) {
  const ws = useCurrentWorkspace();
  const router = useRouter();
  const { state } = useAuth();
  const { data: task, isPending, error, refetch } = useTask(ws.id, taskId);
  const members = useMembers(ws.id);
  const update = useUpdateTask(ws.id);
  const remove = useDeleteTask(ws.id);
  const [tab, setTab] = useState<"comments" | "history">("comments");
  const comments = useComments(ws.id, taskId);
  const commentsTotal = comments.data?.pages[0]?.meta.total ?? 0;

  if (isPending) return <p className="text-gray-500">Loading…</p>;
  if (error) {
    if (isApiError(error) && error.status === 404) {
      return (
        <div>
          <h1 className="text-xl font-semibold">Task not found</h1>
          <Link href={`/w/${ws.id}/tasks`} className="text-blue-600 underline">
            Back to all tasks
          </Link>
        </div>
      );
    }
    return (
      <div className="text-sm text-red-600">
        Couldn&apos;t load task.{" "}
        <button className="underline" onClick={() => refetch()}>
          Retry
        </button>
      </div>
    );
  }

  const readOnly = Boolean(task.project.archivedAt);
  const userId = state.status === "authenticated" ? state.user.id : "";
  const author =
    members.data?.find((m) => m.userId === task.createdById)?.name ??
    "Former member";
  const savingAssignee =
    update.isPending && update.variables?.body.assigneeId !== undefined;

  function save(body: UpdateTaskBody) {
    update.mutate(
      { id: task!.id, body },
      {
        onError: (e) =>
          toast.error(messageFor(isApiError(e) ? e.code : "NETWORK_ERROR")),
      },
    );
  }

  async function onDelete() {
    if (!window.confirm(`Delete "${task!.title}"? This cannot be undone.`))
      return;
    try {
      await remove.mutateAsync(task!.id);
      toast.success("Task deleted");
      router.replace(`/w/${ws.id}/projects/${task!.project.id}`);
    } catch (e) {
      toast.error(messageFor(isApiError(e) ? e.code : "NETWORK_ERROR"));
    }
  }

  const tabClass = (on: boolean) =>
    `-mb-px border-b-2 pb-2 text-sm ${on ? "border-blue-600 font-medium" : "border-transparent text-gray-500"}`;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_16rem]">
      <div>
        <Link
          href={`/w/${ws.id}/projects/${task.project.id}`}
          className="text-sm text-blue-600 hover:underline"
        >
          ← Back to {task.project.name}
        </Link>
        {readOnly && (
          <p className="my-3 rounded bg-yellow-50 p-3 text-sm text-yellow-800">
            This project is archived. Tasks are read-only.
          </p>
        )}
        <InlineEdit
          value={task.title}
          required
          disabled={readOnly}
          onSave={(title) => save({ title })}
          className="mt-2 text-2xl font-semibold"
        />
        <InlineEdit
          value={task.description ?? ""}
          multiline
          disabled={readOnly}
          placeholder="Add a description…"
          onSave={(d) => save({ description: d || null })}
          className="mt-4 text-sm"
        />
        <nav className="mt-8 mb-4 flex gap-4 border-b">
          <button
            className={tabClass(tab === "comments")}
            onClick={() => setTab("comments")}
          >
            Comments ({commentsTotal})
          </button>
          <button
            className={tabClass(tab === "history")}
            onClick={() => setTab("history")}
          >
            History
          </button>
        </nav>
        {tab === "comments" ? (
          <CommentThread taskId={task.id} readOnly={readOnly} />
        ) : (
          <TaskHistory taskId={task.id} />
        )}
      </div>
      <aside className="space-y-4">
        <div>
          <p className={label}>Status</p>
          <select
            value={task.status}
            disabled={readOnly}
            className={control}
            onChange={(e) => save({ status: e.target.value as TaskStatus })}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className={label}>Priority</p>
          <select
            value={task.priority}
            disabled={readOnly}
            className={control}
            onChange={(e) => save({ priority: e.target.value as TaskPriority })}
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className={label}>
            Assignee{" "}
            {savingAssignee && <span className="normal-case">· Saving…</span>}
          </p>
          <select
            value={task.assignee?.id ?? ""}
            disabled={readOnly || savingAssignee}
            className={control}
            onChange={(e) => save({ assigneeId: e.target.value || null })}
          >
            <option value="">Unassigned</option>
            {members.data?.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className={label}>Due</p>
          <div className="flex gap-2">
            <input
              type="datetime-local"
              key={task.dueDate ?? "none"}
              defaultValue={toInputDate(task.dueDate)}
              disabled={readOnly}
              className={control}
              onBlur={(e) => {
                const next = toApiDate(e.target.value);
                if (next !== task.dueDate) save({ dueDate: next });
              }}
            />
            {task.dueDate && !readOnly && (
              <button
                onClick={() => save({ dueDate: null })}
                className="text-sm"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div>
          <p className={label}>Created by</p>
          <p className="text-sm">{author}</p>
        </div>

        {!readOnly && canDeleteTask(ws.role, userId, task) && (
          <button
            onClick={onDelete}
            disabled={remove.isPending}
            className="text-sm text-red-600 hover:underline"
          >
            Delete task
          </button>
        )}
      </aside>
    </div>
  );
}
