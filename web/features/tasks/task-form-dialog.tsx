'use client';

import { useEffect, useRef } from "react";
import { useCreateTask, useMembers, useUpdateTask, type Task, type UpdateTaskBody } from "./api";
import { useProjects } from "../projects/api";
import { taskFormSchema, type TaskFormValues } from "@/lib/validation/task";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toApiDate, toInputDate } from "@/lib/dates";
import { toast } from "sonner";
import { applyApiError } from "@/lib/api/form-errors";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { PRIORITIES, STATUSES } from "./use-task-filters";
import { Button } from "@/components/ui/button";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/labels";

type Props = { wsId: string; task?: Task; fixedProjectId?: string; onClose: () => void };

export function TaskFormDialog({ wsId, task, fixedProjectId, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const create = useCreateTask(wsId);
  const update = useUpdateTask(wsId);
  const mutation = task ? update : create;
  const members = useMembers(wsId);
  const projects = useProjects(wsId, { status: 'active', q: '', page: 1 });

  const { register, handleSubmit, setError, setValue, formState: { errors, dirtyFields } } =
    useForm<TaskFormValues>({
      resolver: zodResolver(taskFormSchema),
      defaultValues: {
        title: task?.title ?? '',
        description: task?.description ?? '',
        projectId: task?.projectId ?? fixedProjectId ?? '',
        status: task?.status ?? 'TODO',
        priority: task?.priority ?? 'MEDIUM',
        dueDate: toInputDate(task?.dueDate ?? null),
        assigneeId: task?.assignee?.id ?? '',
      },
    });

  useEffect(() => { ref.current?.showModal(); }, []);

  async function onSubmit(v: TaskFormValues) {
    try {
      if (task) {
        const body: UpdateTaskBody = {};
        if (dirtyFields.title) body.title = v.title;
        if (dirtyFields.description) body.description = v.description || null;
        if (dirtyFields.status) body.status = v.status;
        if (dirtyFields.priority) body.priority = v.priority;
        if (dirtyFields.dueDate) body.dueDate = toApiDate(v.dueDate);
        if (dirtyFields.assigneeId) body.assigneeId = v.assigneeId || null;

        if (Object.keys(body).length === 0) { onClose(); return; }
        await update.mutateAsync({ id: task.id, body });
        toast.success('Task updated');
      } else {
        // create не приймає null → порожні поля просто не надсилаємо
        await create.mutateAsync({
          projectId: v.projectId,
          title: v.title,
          description: v.description || undefined,
          status: v.status,
          priority: v.priority,
          dueDate: toApiDate(v.dueDate) ?? undefined,
          assigneeId: v.assigneeId || undefined,
        });
        toast.success('Task created');
      }
      onClose();
    } catch (e) {
      applyApiError(e, setError, { ASSIGNEE_NOT_A_MEMBER: 'assigneeId' });
    }
  }

  const select = 'mb-3 w-full rounded-md border px-3 py-2';

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-full max-w-lg rounded-xl p-6 backdrop:bg-black/40">
      <h2 className="mb-4 text-lg font-semibold">{task ? 'Edit task' : 'New task'}</h2>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormError message={errors.root?.message} />
        <Input label="Title" {...register('title')} error={errors.title?.message} />

        <label htmlFor="task-description" className="mb-1 block text-sm font-medium">Description</label>
        <textarea id="task-description" rows={4} {...register('description')} className={select} />

        {!task && !fixedProjectId && (
          <>
            <label htmlFor="task-project" className="mb-1 block text-sm font-medium">Project</label>
            <select id="task-project" {...register('projectId')} className={select}>
              <option value="">Choose…</option>
              {projects.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {errors.projectId && <p className="mb-2 text-sm text-red-600">{errors.projectId.message}</p>}
          </>
        )}

        <div className="grid grid-cols-2 gap-3">
          <select {...register('status')} className={select} aria-label="Status">
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <select {...register('priority')} className={select} aria-label="Priority">
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </select>
        </div>

        <label htmlFor="task-assignee" className="mb-1 block text-sm font-medium">Assignee</label>
        <select id="task-assignee" {...register('assigneeId')} className={select}>
          <option value="">Unassigned</option>
          {members.data?.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
        </select>
        {errors.assigneeId && <p className="mb-2 text-sm text-red-600">{errors.assigneeId.message}</p>}

        <label htmlFor="task-due" className="mb-1 block text-sm font-medium">Due date</label>
        <div className="mb-3 flex gap-2">
          <input id="task-due" type="datetime-local" {...register('dueDate')} className="flex-1 rounded-md border px-3 py-2" />
          {/* shouldDirty: інакше dirtyFields.dueDate не з'явиться і PATCH не прибере дедлайн */}
          <button type="button" onClick={() => setValue('dueDate', '', { shouldDirty: true })} className="px-2 text-sm">
            Clear
          </button>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2">Cancel</button>
          <Button type="submit" className="w-auto" loading={mutation.isPending}>Save</Button>
        </div>
      </form>
    </dialog>
  );
}
