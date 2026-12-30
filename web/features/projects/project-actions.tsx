'use client';

import { useState } from "react";
import type { Role } from "../workspaces/api";
import { useArchiveProject, useDeleteProject, useUnarchiveProject, type Project } from "./api";
import { toast } from "sonner";
import { messageFor } from "@/lib/api/error-messages";
import { isApiError } from "@/lib/api/error";
import { canClient } from "@/lib/permissions";

type Props = { wsId: string; project: Project; role: Role; onEdit: () => void };

export function ProjectActions({ wsId, project, role, onEdit }: Props) {
  const archive = useArchiveProject(wsId);
  const unarchive = useUnarchiveProject(wsId);
  const remove = useDeleteProject(wsId);
  const [hasTasks, setHasTasks] = useState(false);
  const isArchived = project.archivedAt !== null;

  async function onArchiveToggle() {
    try {
      if (isArchived) {
        await unarchive.mutateAsync(project.id);
        toast.success('Project unarchived');
      } else {
        await archive.mutateAsync(project.id);
        toast.success('Project archived');
      }
      setHasTasks(false);
    } catch (e) {
      toast.error(messageFor(isApiError(e) ? e.code : 'NETWORK_ERROR'));
    }
  }

  async function onDelete() {
    if (!window.confirm(`Delete "${project.name}"? This cannot be undone.`)) return;
    try {
      await remove.mutateAsync(project.id);
      toast.success('Project deleted');
    } catch (e) {
      if (isApiError(e) && e.code === 'PROJECT_HAS_TASKS') setHasTasks(true);
      else toast.error(messageFor(isApiError(e) ? e.code : 'NETWORK_ERROR'));
    }
  }

  const busy = archive.isPending || unarchive.isPending || remove.isPending;

  return (
    <div className="mt-2 text-sm">
      <div className="flex gap-3">
        {canClient(role, 'project:update') && !isArchived && (
          <button onClick={onEdit} disabled={busy} className="text-blue-600 hover:underline">Edit</button>
        )}
        {canClient(role, 'project:archive') && (
          <button onClick={onArchiveToggle} disabled={busy} className="text-blue-600 hover:underline">
            {isArchived ? 'Unarchive' : 'Archive'}
          </button>
        )}
        {canClient(role, 'project:delete') && (
          <button onClick={onDelete} disabled={busy} className="text-red-600 hover:underline">Delete</button>
        )}
      </div>

      {hasTasks && (
        <p className="mt-2 rounded bg-yellow-50 p-2 text-yellow-800">
          {messageFor('PROJECT_HAS_TASKS')}{' '}
          {!isArchived && (
            <button onClick={onArchiveToggle} className="font-medium underline">Archive</button>
          )}
        </p>
      )}
    </div>
  );
}
