import { TaskDetails } from "@/features/tasks/task-details";
import { Suspense } from "react";

export const metadata = { title: 'Task' };

export default function TaskPage({ params }: PageProps<'/w/[workspaceId]/tasks/[taskId]'>) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading…</p>}>
      <TaskContent params={params} />
    </Suspense>
  );
}

async function TaskContent({ params }: { params: PageProps<'/w/[workspaceId]/tasks/[taskId]'>['params'] }) {
  const { taskId } = await params;
  return <TaskDetails taskId={taskId} />;
}
