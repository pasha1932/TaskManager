"use client";

import { Button } from "@/components/ui/button";
import { useProjects, type Project } from "@/features/projects/api";
import { ProjectActions } from "@/features/projects/project-actions";
import { ProjectFormDialog } from "@/features/projects/project-form-dialog";
import { useCurrentWorkspace } from "@/features/workspaces/current-workspace";
import { canClient } from "@/lib/permissions";
import type { ProjectFilters, ProjectStatus } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const STATUSES: ProjectStatus[] = ["active", "archived", "all"];

function readFilters(sp: URLSearchParams): ProjectFilters {
  const status = sp.get("status");
  const page = Number(sp.get("page"));
  return {
    status: STATUSES.includes(status as ProjectStatus)
      ? (status as ProjectStatus)
      : "active",
    q: sp.get("q") ?? "",
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

export function ProjectsView() {
  const ws = useCurrentWorkspace();
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = readFilters(searchParams);
  const [dialog, setDialog] = useState<{ project?: Project } | null>(null);

  function setFilter(patch: Partial<ProjectFilters>) {
    const next = { ...filters, ...patch };
    if (patch.status !== undefined || patch.q !== undefined) next.page = 1;

    const params = new URLSearchParams();
    if (next.status !== "active") params.set("status", next.status);
    if (next.q) params.set("q", next.q);
    if (next.page > 1) params.set("page", String(next.page));
    router.replace(`?${params}`);
  }

  const [search, setSearch] = useState(filters.q);
  const debouncedSearch = useDebouncedValue(search);
  useEffect(() => {
    if (debouncedSearch.trim() !== filters.q)
      setFilter({ q: debouncedSearch.trim() });
  }, [debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isPending, isError, refetch, isPlaceholderData } = useProjects(
    ws.id,
    filters,
  );

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Projects</h2>
        {canClient(ws.role, "project:create") && (
          <Button className="w-auto" onClick={() => setDialog({})}>
            New project
          </Button>
        )}
      </div>
      <div className="mb-4 flex gap-2">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setFilter({ status: s })}
            className={`rounded px-3 py-1 text-sm capitalize ${filters.status === s ? "bg-blue-600 text-white" : "bg-gray-100"}`}
          >
            {s}
          </button>
        ))}
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search projects…"
        className="mb-4 w-full max-w-sm rounded-md border px-3 py-2"
      />

      {isPending ? (
        <ul className="space-y-2">
          {[1, 2, 3].map((i) => (
            <li key={i} className="h-16 animate-pulse rounded bg-gray-200" />
          ))}
        </ul>
      ) : isError ? (
        <div className="text-sm text-red-600">
          Couldn&apos;t load projects.{" "}
          <button className="underline" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      ) : data.data.length === 0 ? (
        <p className="text-gray-500">
          {filters.q ? `Nothing matches "${filters.q}"` : "No projects yet"}
        </p>
      ) : (
        <>
          <ul className={`space-y-2 ${isPlaceholderData ? "opacity-50" : ""}`}>
            {data.data.map((p) => (
              <li key={p.id} className="rounded-lg border p-4">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/w/${ws.id}/projects/${p.id}`}
                    className="font-medium hover:underline"
                  >
                    {p.name}
                  </Link>
                  {p.archivedAt && (
                    <span className="rounded bg-gray-200 px-2 text-xs">
                      Archived
                    </span>
                  )}
                </div>
                {p.description && (
                  <p className="truncate text-sm text-gray-600">
                    {p.description}
                  </p>
                )}
                <p className="text-xs text-gray-500">
                  {p.taskCount} {p.taskCount === 1 ? "task" : "tasks"}
                </p>
                <ProjectActions
                  wsId={ws.id}
                  project={p}
                  role={ws.role}
                  onEdit={() => setDialog({ project: p })}
                />
              </li>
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
        <ProjectFormDialog
          wsId={ws.id}
          project={dialog.project}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
