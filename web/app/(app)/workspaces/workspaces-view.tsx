'use client';

import { useWorkspaces } from "@/features/workspaces/api";
import { CreateWorkspaceForm } from "./create-workspace-form";
import Link from "next/link";

export function WorkspacesView() {
  const { data, isPending, isError, refetch } = useWorkspaces();

  if (isPending) return <p className="text-gray-500">Loading…</p>;
  if (isError) return (
      <div className="text-sm text-red-600">
        Couldn&apos;t load workspaces.{' '}
        <button className="underline" onClick={() => refetch()}>Retry</button>
      </div>
    );

  if (data.length === 0) {
    return (
      <div className="mx-auto max-w-sm">
        <h1 className="mb-4 text-xl font-semibold">Create your first workspace</h1>
        <CreateWorkspaceForm />
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Your workspaces</h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((w) => (
          <Link key={w.id} href={`/w/${w.id}/projects`} className="rounded-lg border p-4 hover:shadow">
            <p className="font-medium">{w.name}</p>
            <p className="text-sm text-gray-500">{w.role.toLowerCase()}</p>
          </Link>
        ))}
      </div>
      <div className="mt-8 max-w-sm"><CreateWorkspaceForm /></div>   {/* щоб можна було створити ще один */}
    </div>
  );
}
