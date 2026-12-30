import type { TaskFilters, TaskPriority, TaskSort, TaskStatus } from "@/lib/query-keys";
import { useRouter, useSearchParams } from "next/navigation";

export const STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
export const PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
export const SORTS: { value: TaskSort; label: string }[] = [
  { value: '-createdAt', label: 'Newest' },
  { value: 'dueDate', label: 'Due date' },
  { value: '-priority', label: 'Priority (high first)' },
  { value: 'title', label: 'Title' },
];

export const DEFAULT_FILTERS: TaskFilters = {
  q: '', status: [], priority: [], assigneeId: '', overdue: false, sort: '-createdAt', page: 1, projectId: '',
};

function readList<T extends string>(value: string | null, allowed: T[]): T[] {
  if (!value) return [];
  return value.split(',').filter((v): v is T => allowed.includes(v as T));
}

function readFilters(sp: URLSearchParams): TaskFilters {
  const page = Number(sp.get('page'));
  const sort = sp.get('sort') as TaskSort;
  return {
    q: sp.get('q') ?? '',
    status: readList(sp.get('status'), STATUSES),
    priority: readList(sp.get('prority'), PRIORITIES),
    assigneeId: sp.get('assigneeId') ?? '',
    overdue: sp.get('overdue') === 'true',
    sort: SORTS.some((s) => s.value === sort) ? sort : DEFAULT_FILTERS.sort,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    projectId: sp.get('projectId') ?? '',
  };
}

export function filtersToParams(f: TaskFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.status.length) p.set('status', f.status.join(','));
  if (f.priority.length) p.set('priority', f.priority.join(','));
  if (f.assigneeId) p.set('assigneeId', f.assigneeId);
  if (f.overdue) p.set('overdue', 'true');
  if (f.sort !== DEFAULT_FILTERS.sort) p.set('sort', f.sort);
  if (f.page > 1) p.set('page', String(f.page));
  if (f.projectId) p.set('projectId', f.projectId);
  return p;
}

export function useTaskFilters(fixedProjectId?: string) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromUrl = readFilters(searchParams);
  const filters: TaskFilters = fixedProjectId ? { ...fromUrl, projectId: fixedProjectId } : fromUrl;

  function write(next: TaskFilters) {
    const params = filtersToParams(fixedProjectId ? { ...next, projectId: '' } : next);
    router.replace(`?${params}`);
  }

  function setFilter(patch: Partial<TaskFilters>) {
    const next = { ...filters, ...patch };
    if (!('page' in patch)) next.page = 1;
    write(next);
  }

  function resetFilters() {
    write({ ...DEFAULT_FILTERS, projectId: filters.projectId });   
  }


  const isFiltered =
    filtersToParams({ ...filters, page: 1, projectId: fixedProjectId ? '' : filters.projectId }).size > 0;

  return { filters, setFilter, resetFilters, isFiltered };
}
