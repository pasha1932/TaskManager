"use client";

import { useAuth } from "@/lib/auth/auth-provider";
import { useCurrentWorkspace } from "../workspaces/current-workspace";
import {
  useComments,
  useCreateComment,
  useDeleteComment,
  useUpdateComment,
  type Comment,
} from "./api";
import { useState } from "react";
import { toast } from "sonner";
import { messageFor } from "@/lib/api/error-messages";
import { isApiError } from "@/lib/api/error";
import { Button } from "@/components/ui/button";
import { canDeleteComment } from "@/lib/permissions";
import { formatDue, initials, timeAgo } from "@/lib/format";

export function CommentThread({
  taskId,
  readOnly,
}: {
  taskId: string;
  readOnly: boolean;
}) {
  const ws = useCurrentWorkspace();
  const { state } = useAuth();
  const userId = state.status === "authenticated" ? state.user.id : "";
  const {
    data,
    isPending,
    isError,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useComments(ws.id, taskId);
  const create = useCreateComment(ws.id, taskId);

  const [body, setBody] = useState("");

  const comments = data?.pages.flatMap((p) => p.data) ?? [];
  async function send() {
    const text = body.trim();
    if (!text || create.isPending) return;
    try {
      const created = await create.mutateAsync(text);
      setBody("");
      requestAnimationFrame(() => {
        document
          .getElementById(`comment-${created.id}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    } catch (e) {
      toast.error(messageFor(isApiError(e) ? e.code : "NETWORK_ERROR"));
    }
  }

  return (
    <section className="">
      {isPending ? (
        <p className="text-gray-500">Loading…</p>
      ) : isError ? (
        <p className="text-sm text-red-600">
          Couldn&apos;t load comments.{" "}
          <button className="underline" onClick={() => refetch()}>
            Retry
          </button>
        </p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-gray-500">No comments yet</p>
      ) : (
        <ul className="space-y-4">
          {comments.map((c) => (
            <CommentItem
              key={c.id}
              comment={c}
              taskId={taskId}
              userId={userId}
              readOnly={readOnly}
            />
          ))}
        </ul>
      )}

      {hasNextPage && (
        <button
          onClick={() => fetchNextPage()}
          disabled={isFetchingNextPage}
          className="mt-4 text-sm text-blue-600 underline"
        >
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </button>
      )}

      {!readOnly && (
        <div className="mt-6">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void send();
              }
            }}
            rows={3}
            maxLength={5000}
            placeholder="Write a comment… (⌘/Ctrl+Enter to send)"
            className="w-full rounded-md border px-3 py-2 text-sm"
          />
          <Button
            className="mt-2 w-auto"
            onClick={() => void send()}
            disabled={!body.trim() || create.isPending}
            loading={create.isPending}
          >
            Comment
          </Button>
        </div>
      )}
    </section>
  );
}

function CommentItem({
  comment,
  taskId,
  userId,
  readOnly,
}: {
  comment: Comment;
  taskId: string;
  userId: string;
  readOnly: boolean;
}) {
  const ws = useCurrentWorkspace();
  const update = useUpdateComment(ws.id, taskId);
  const remove = useDeleteComment(ws.id, taskId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);

  const isOwn = comment.author.id === userId;
  const canEdit = !readOnly && isOwn;
  const canDelete = !readOnly && canDeleteComment(ws.role, userId, comment);

  async function save() {
    const text = draft.trim();
    if (!text) return;
    if (text === comment.body) {
      setEditing(false);
      return;
    }
    try {
      await update.mutateAsync({ id: comment.id, body: text });
      setEditing(false);
    } catch (e) {
      toast.error(messageFor(isApiError(e) ? e.code : "NETWORK_ERROR"));
    }
  }

  async function onDelete() {
    if (!window.confirm("Delete this comment?")) return;
    try {
      await remove.mutateAsync(comment.id);
    } catch (e) {
      toast.error(messageFor(isApiError(e) ? e.code : "NETWORK_ERROR"));
    }
  }

  return (
    <li id={`comment-${comment.id}`} className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs">
        {comment.author.isMember ? initials(comment.author.name) : "?"}
      </span>
      <div className="flex-1">
        <p className="text-sm">
          <span
            className={
              comment.author.isMember ? "font-medium" : "text-gray-400"
            }
          >
            {comment.author.name}
          </span>
          {" · "}
          <span className="text-gray-500" title={formatDue(comment.createdAt)}>
            {timeAgo(comment.createdAt)}
          </span>
          {comment.edited && <span className="text-gray-400"> (edited)</span>}
        </p>

        {editing ? (
          <div className="mt-1">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              maxLength={5000}
              className="w-full rounded-md border px-2 py-1 text-sm"
            />
            <div className="flex gap-2">
              <Button
                className="w-auto"
                onClick={() => void save()}
                loading={update.isPending}
              >
                Save
              </Button>
              <button
                onClick={() => {
                  setDraft(comment.body);
                  setEditing(false);
                }}
                className="text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-1 text-sm whitespace-pre-wrap">{comment.body}</p>
        )}

        {!editing && (canEdit || canDelete) && (
          <div className="mt-1 flex gap-3 text-xs">
            {canEdit && (
              <button
                onClick={() => {
                  setDraft(comment.body);
                  setEditing(true);
                }}
                className="text-blue-600 hover:underline"
              >
                Edit
              </button>
            )}
            {canDelete && (
              <button
                onClick={onDelete}
                disabled={remove.isPending}
                className="text-red-600 hover:underline"
              >
                Delete
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
