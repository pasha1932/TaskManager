"use client";

import { isApiError } from "@/lib/api/error";
import { useWorkspace, type Workspace } from "./api";
import { createContext, useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const WorkspaceContext = createContext<Workspace | null>(null);

export function useCurrentWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx)
    throw new Error("useCurrentWorkspace must be used inside a workspace page");
  return ctx;
}

export function WorkspaceShell({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const { data, isPending, error, refetch } = useWorkspace(id);
  const pathname = usePathname();
  const tabs = [
    { href: `/w/${id}/projects`, label: "Projects" },
    { href: `/w/${id}/tasks`, label: "All tasks" },
  ];

  if (isPending) return <p className="text-gray-500">Loading…</p>;

  if (error) {
    if (isApiError(error) && error.status === 404) {
      return (
        <div>
          <h1 className="text-xl font-semibold">Workspace not found</h1>
          <Link href="/workspaces" className="text-blue-600 underline">
            Back to workspaces
          </Link>
        </div>
      );
    }
    return (
      <div className="text-sm text-red-600">
        Couldn&apos;t load workspace.{" "}
        <button className="underline" onClick={() => refetch()}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <WorkspaceContext value={data}>
      <h1 className="mb-6 text-2xl font-semibold">{data.name}</h1>
      <nav className="mb-6 flex gap-4 border-b">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={`-mb-px border-b-2 pb-2 text-sm ${pathname.startsWith(t.href) ? "border-blue-600 font-medium" : "border-transparent text-gray-500"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </WorkspaceContext>
  );
}
