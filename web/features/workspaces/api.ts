import { api } from "@/lib/api/client";
import { qk } from "@/lib/query-keys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type Role = 'OWNER' | 'ADMIN' | 'MEMBER';
export type Workspace = { id: string; name: string; role: Role; createdAt: string };
type DataResponse<T> = { data: T };
export function useWorkspaces() {
  return useQuery({
    queryKey: qk.workspaces(),
    queryFn: async () => (await api<DataResponse<Workspace[]>>('/workspaces')).data,
  });
}

export function useWorkspace(id: string) {
  return useQuery({
    queryKey: qk.workspace(id),
    queryFn: async () => (await api<DataResponse<Workspace>>(`/workspaces/${id}`)).data,
  });
}

export function useCreateWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { name: string }) =>
      (await api<DataResponse<Workspace>>('/workspaces', { method: 'POST', body })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.workspaces() }),
  });
}
