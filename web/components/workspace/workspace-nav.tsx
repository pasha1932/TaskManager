'use client';

import { useWorkspaces } from "@/features/workspaces/api";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function WorkspaceNav() {
  const { data, isPending, isError, refetch } = useWorkspaces();
  const pathname = usePathname();

  if (isPending) {
    return (
      <ul className="space-y-2">
        {[1, 2, 3].map((i) => <li key={i} className="h-8 animate-pulse rounded bg-gray-200" />)}
      </ul>
    );
  }

  if (isError) {
    return (
      <div className="text-sm text-red-600">
        Couldn&apos;t load workspaces.{' '}
        <button className="underline" onClick={() => refetch()}>Retry</button>
      </div>
    );
  }

  return (
    <ul className="space-y-1">
      {data.map((w) => {
        const active = pathname.startsWith(`/w/${w.id}`);
        return (
          <li key={w.id}>
            <Link
              href={`/w/${w.id}/projects`}
              className={`block rounded px-2 py-1 ${active ? 'bg-blue-50 font-medium text-blue-700' : 'hover:bg-gray-100'}`}
            >
              {w.name}
              <span className="block text-xs text-gray-500">{w.role.toLowerCase()}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
