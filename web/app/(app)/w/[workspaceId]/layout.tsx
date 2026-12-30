import { WorkspaceShell } from "@/features/workspaces/current-workspace";
import { Suspense } from "react";

export default function WorkspaceLayout({ children, params }: LayoutProps<'/w/[workspaceId]'>) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading…</p>}>
      <WorkspaceGate params={params}>{children}</WorkspaceGate>
    </Suspense>
  );
}

async function WorkspaceGate({ params, children }: {
  params: LayoutProps<"/w/[workspaceId]">['params'];
  children: React.ReactNode;
}) {
  const { workspaceId } = await params;
  return <WorkspaceShell id={workspaceId}>{children}</WorkspaceShell>;
}
