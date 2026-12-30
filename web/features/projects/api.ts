import { api } from "@/lib/api/client";
import type { Paginated } from "@/lib/api/types";
import { qk, type ProjectFilters } from "@/lib/query-keys";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type Project = {
  id: string;
  name: string;
  description: string | null;
  archivedAt: string | null;
  taskCount: number;
  createdAt: string;
  updatedAt: string;
};


export function useProjects(wsId: string, filters: ProjectFilters) {
  return useQuery({
    queryKey: qk.projects(wsId, filters),
    queryFn: () => {
      const params = new URLSearchParams({ status: filters.status, page: String(filters.page) });
      if (filters.q) params.set('q', filters.q);
      return api<Paginated<Project>>(`/workspaces/${wsId}/projects?${params}`);
    },
    placeholderData: keepPreviousData,
  });
}

export function useProject(wsId: string, id: string | undefined) {
  return useQuery({
    queryKey: qk.project(wsId, id ?? ''),
    queryFn: async () => (await api<{ data: Project }>(`/workspaces/${wsId}/projects/${id}`)).data,
    enabled: Boolean(id),
  });
}

type DataResponse<T> = { data: T };

function useInvalidateProjects(wsId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['workspaces', wsId, 'projects'] });
}

export function useCreateProject(wsId: string) {
  const invalidate = useInvalidateProjects(wsId);
  return useMutation({
    mutationFn: async (body: { name: string; description?: string }) =>
      (await api<DataResponse<Project>>(`/workspaces/${wsId}/projects`, { method: 'POST', body })).data,
    onSuccess: invalidate,
  });
}

export function useUpdateProject(wsId: string) {
  const invalidate = useInvalidateProjects(wsId);
  return useMutation({
    mutationFn: async ({ id, ...body }: { id: string; name: string; description: string }) =>
      (await api<DataResponse<Project>>(`/workspaces/${wsId}/projects/${id}`, { method: 'PATCH', body })).data,
    onSuccess: invalidate,
  });
}

export function useArchiveProject(wsId: string) {
  const invalidate = useInvalidateProjects(wsId);
  return useMutation({
    mutationFn: async (id: string) =>
      (await api<DataResponse<Project>>(`/workspaces/${wsId}/projects/${id}/archive`, { method: 'POST' })).data,
    onSuccess: invalidate,
  });
}
export function useUnarchiveProject(wsId: string) {
  const invalidate = useInvalidateProjects(wsId);
  return useMutation({
    mutationFn: async (id: string) =>
      (await api<DataResponse<Project>>(`/workspaces/${wsId}/projects/${id}/unarchive`, { method: 'POST' })).data,
    onSuccess: invalidate,
  });
}


export function useDeleteProject(wsId: string) {
  const invalidate = useInvalidateProjects(wsId);
  return useMutation({
    mutationFn: (id: string) => api<void>(`/workspaces/${wsId}/projects/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
