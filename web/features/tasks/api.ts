import {
  qk,
  type TaskFilters,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/query-keys";
import type { Role } from "../workspaces/api";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Paginated } from "@/lib/api/types";
import { filtersToParams } from "./use-task-filters";
import { toast } from "sonner";
import { messageFor } from "@/lib/api/error-messages";
import { isApiError } from "@/lib/api/error";

export type Task = {
  id: string;
  projectId: string;
  project: { id: string; name: string; archivedAt: string | null };
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignee: { id: string; name: string } | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateTaskBody = {
  projectId: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
  assigneeId?: string;
};

export type UpdateTaskBody = Partial<{
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assigneeId: string | null;
}>;

export type Member = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
};

type TaskList = Paginated<Task>;

export type TaskChange = { from: unknown; to: unknown };

export type AuditEvent = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  data: unknown;
  actor: { id: string; name: string };
  createdAt: string;
};

export function useTasks(wsId: string, filters: TaskFilters) {
  return useQuery({
    queryKey: qk.tasks(wsId, filters),
    queryFn: () =>
      api<Paginated<Task>>(
        `/workspaces/${wsId}/tasks?${filtersToParams(filters)}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useTask(wsId: string, taskId: string) {
  return useQuery({
    queryKey: qk.task(wsId, taskId),
    queryFn: async () =>
      (await api<{ data: Task }>(`/workspaces/${wsId}/tasks/${taskId}`)).data,
  });
}

export function useMembers(wsId: string) {
  return useQuery({
    queryKey: qk.members(wsId),
    queryFn: async () =>
      (await api<{ data: Member[] }>(`/workspaces/${wsId}/members`)).data,
    staleTime: 5 * 60000,
  });
}

function useInvalidateTasks(wsId: string, alsoProjects: boolean) {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({
      queryKey: ["workspaces", wsId, "tasks"],
    });
    if (alsoProjects)
      await queryClient.invalidateQueries({
        queryKey: ["workspaces", wsId, "projects"],
      });
  };
}

export function useCreateTask(wsId: string) {
  const invalidate = useInvalidateTasks(wsId, true);
  return useMutation({
    mutationFn: async (body: CreateTaskBody) =>
      (
        await api<{ data: Task }>(`/workspaces/${wsId}/tasks`, {
          method: "POST",
          body,
        })
      ).data,
    onSuccess: invalidate,
  });
}

export function useUpdateTask(wsId: string) {
  const queryClient = useQueryClient();
  const tasksKey = ["workspaces", wsId, "tasks"] as const;

  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateTaskBody }) =>
      (
        await api<{ data: Task }>(`/workspaces/${wsId}/tasks/${id}`, {
          method: "PATCH",
          body,
        })
      ).data,

    onMutate: async ({ id, body }) => {
      await queryClient.cancelQueries({ queryKey: tasksKey });

      const previous = queryClient.getQueriesData({ queryKey: tasksKey });

      
      const patch = Object.fromEntries(
        Object.entries(body).filter(([key]) => key !== "assigneeId"),
      ) as Partial<Task>;

      queryClient.setQueryData<Task>(
        qk.task(wsId, id),
        (old) => old && { ...old, ...patch },
      );

      queryClient.setQueriesData({ queryKey: tasksKey }, (old: unknown) =>
        isTaskList(old)
          ? {
              ...old,
              data: old.data.map((t) => (t.id === id ? { ...t, ...patch } : t)),
            }
          : old,
      );

      return { previous };
    },

    onError: (_err, _vars, ctx) => {
      ctx?.previous.forEach(([key, data]) =>
        queryClient.setQueryData(key, data),
      );
    },

    onSuccess: (serverTask) =>
      queryClient.setQueryData(qk.task(wsId, serverTask.id), serverTask),

    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });
}

export function useDeleteTask(wsId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/workspaces/${wsId}/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: async (_data, id) => {
      await queryClient.invalidateQueries({
        queryKey: ['workspaces', wsId, 'tasks'],
        predicate: (q) => q.queryKey[3] !== id,
      });
      await queryClient.invalidateQueries({ queryKey: ['workspaces', wsId, 'projects'] });
    },
  });
}

function isTaskList(v: unknown): v is TaskList {
  return (
    typeof v === "object" &&
    v !== null &&
    "data" in v &&
    Array.isArray((v as TaskList).data)
  );
}

export function useUpdateTaskStatus(wsId: string) {
  const queryClient = useQueryClient();
  const tasksKey = ["workspaces", wsId, "tasks"] as const;

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      api<{ data: Task }>(`/workspaces/${wsId}/tasks/${id}`, {
        method: "PATCH",
        body: { status },
      }),

    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: tasksKey });

      const previous = queryClient.getQueriesData({ queryKey: tasksKey });

      queryClient.setQueriesData({ queryKey: tasksKey }, (old: unknown) =>
        isTaskList(old)
          ? {
              ...old,
              data: old.data.map((t) => (t.id === id ? { ...t, status } : t)),
            }
          : old,
      );

      return { previous };
    },

    onError: (err, _vars, ctx) => {
      ctx?.previous.forEach(([key, data]) =>
        queryClient.setQueryData(key, data),
      );
      toast.error(messageFor(isApiError(err) ? err.code : "NETWORK_ERROR"));
    },

    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });
}

export function useTaskHistory(wsId: string, taskId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: qk.taskHistory(wsId, taskId),
    queryFn: ({ pageParam }) =>
      api<Paginated<AuditEvent>>(`/workspaces/${wsId}/tasks/${taskId}/history?page=${pageParam}&limit=20`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
    enabled,
  });
}
