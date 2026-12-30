'use client';

import { formatDue, timeAgo } from "@/lib/format";
import { describeEvent } from "./describe-event";
import { useCurrentWorkspace } from "../workspaces/current-workspace";
import { useMembers, useTaskHistory } from "./api";
import { useMemo } from "react";

export function TaskHistory({ taskId }: { taskId: string }) {
  const ws = useCurrentWorkspace();
  const members = useMembers(ws.id);
  const history = useTaskHistory(ws.id, taskId, true);

  const membersById = useMemo(
    () => Object.fromEntries((members.data ?? []).map((m) => [m.userId, m.name])),
    [members.data],
  );

  if (history.isPending || members.isPending) return <p className="text-gray-500">Loading…</p>;
  if (history.isError) return (
      <div className="text-sm text-red-600">
        Couldn&apos;t load history.{" "}
        <button className="underline" onClick={() => history.refetch()}>
          Retry
        </button>
      </div>
    );

  const events = history.data.pages.flatMap((p) => p.data);
  if (events.length === 0) return <p className="text-sm text-gray-500">No history yet</p>;

  return (
    <div>
      <ul className="space-y-2">
        {events.map((e) => (
          <li key={e.id} className="text-sm">
            {describeEvent(e, membersById)}
            <span className="text-gray-500" title={formatDue(e.createdAt)}> · {timeAgo(e.createdAt)}</span>
          </li>
        ))}
      </ul>
      {history.hasNextPage && (
        <button onClick={() => history.fetchNextPage()} disabled={history.isFetchingNextPage}
          className="mt-4 text-sm text-blue-600 underline">
          {history.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  );
}
