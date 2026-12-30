import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { RequireAuth } from "@/components/auth/require-auth";
import { FullScreenSpinner } from "@/components/ui/full-screen-spinner";
import { WorkspaceNav } from "@/components/workspace/workspace-nav";

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={<FullScreenSpinner />}>
      <RequireAuth>
        <div className="flex min-h-screen">
          <aside className="w-60 border-r p-4">
            <p className="mb-2 text-sm font-semibold uppercase text-gray-500">Workspaces</p>
            <WorkspaceNav />
          </aside>
          <div className="flex flex-1 flex-col">
            <AppHeader />
            <main className="flex-1 p-6">{children}</main>
          </div>
        </div>
      </RequireAuth>
    </Suspense>
  );
}
