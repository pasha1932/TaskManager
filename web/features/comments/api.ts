import { api } from "@/lib/api/client";
import type { Paginated } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

export type Comment = {
  id: string;
  body: string;
  author: { id: string; name: string; isMember: boolean };
  edited: boolean;
  createdAt: string;
  updatedAt: string;
};

const base = (wsId: string, taskId: string) => `/workspaces/${wsId}/tasks/${taskId}/comments`;

export function useComments(wsId: string, taskId: string) {
  return useInfiniteQuery({
    queryKey: qk.comments(wsId, taskId),
    queryFn: ({ pageParam }) => api<Paginated<Comment>>(`${base(wsId, taskId)}?page=${pageParam}&limit=20`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
}

function useInvalidateComments(wsId: string, taskId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: qk.comments(wsId, taskId) });
}

export function useCreateComment(wsId: string, taskId: string) {
  const invalidate = useInvalidateComments(wsId, taskId);
  return useMutation({
    mutationFn: async (body: string) =>
      (await api<{ data: Comment }>(base(wsId, taskId), { method: 'POST', body: { body } })).data,
    onSuccess: invalidate,
  });
}

export function useUpdateComment(wsId: string, taskId: string) {
  const invalidate = useInvalidateComments(wsId, taskId);
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) =>
      (await api<{ data: Comment }>(`${base(wsId, taskId)}/${id}`, { method: 'PATCH', body: { body } })).data,
    onSuccess: invalidate,
  });
}

export function useDeleteComment(wsId: string, taskId: string) {
  const invalidate = useInvalidateComments(wsId, taskId);
  return useMutation({
    mutationFn: (id: string) => api<void>(`${base(wsId, taskId)}/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
