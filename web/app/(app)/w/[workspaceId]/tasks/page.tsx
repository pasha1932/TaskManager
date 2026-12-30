import { TaskList } from "@/features/tasks/task-list";
import { Suspense } from "react";

export const metadata = { title: 'All tasks' };

export default function AllTasksPage() {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading…</p>}>
      <TaskList />
    </Suspense>
  );
}
