import { TaskList } from "@/features/tasks/task-list";
import { Suspense } from "react";

export default function ProjectTasksPage({ params }: PageProps<'/w/[workspaceId]/projects/[projectId]'>) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading…</p>}>
      <ProjectTasks params={params} />
    </Suspense>
  );
}

async function ProjectTasks({ params }: { params: PageProps<'/w/[workspaceId]/projects/[projectId]'>['params'] }) {
  const { projectId } = await params;
  return <TaskList projectId={projectId} />;
}
