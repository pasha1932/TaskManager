import { z } from "zod";
import { idSchema } from "../../shared/id.js";
import { TaskPriority, TaskStatus } from "../../generated/prisma/enums.js";
import { paginationQuerySchema } from "../../shared/pagination.js";

const csv = <T extends Record<string, string>>(e: T) =>
  z
    .string()
    .transform((s) => s.split(","))
    .pipe(z.array(z.enum(e)).min(1))
    .optional();

export const TASK_SORTS = [
  "createdAt",
  "-createdAt",
  "dueDate",
  "-dueDate",
  "priority",
  "-priority",
  "title",
  "-title",
] as const;

export type TaskSort = (typeof TASK_SORTS)[number];

export const createTaskSchema = z.strictObject({
  projectId: idSchema,
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(10_000).optional(),
  status: z.enum(TaskStatus).default("TODO"),
  priority: z.enum(TaskPriority).default("MEDIUM"),
  dueDate: z.iso.datetime({ offset: true }).optional(),
  assigneeId: idSchema.optional(),
});
export const taskParamsSchema = z.object({ taskId: idSchema });
export const updateTaskSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(10_000).nullable().optional(),
    status: z.enum(TaskStatus).optional(),
    priority: z.enum(TaskPriority).optional(),
    dueDate: z.iso.datetime({ offset: true }).nullable().optional(),
    assigneeId: idSchema.nullable().optional(),
  })
  .refine((o) => Object.keys(o).length > 0, "Nothing to update");

export const listTasksQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
  projectId: idSchema.optional(),
  status: csv(TaskStatus),
  priority: csv(TaskPriority),
  assigneeId: z.union([z.literal('me'), z.literal('none'), idSchema]).optional(),
  overdue: z.stringbool().optional(),
  dueBefore: z.iso.datetime({ offset: true }).optional(),
  dueAfter: z.iso.datetime({ offset: true }).optional(),
  sort: z.enum(TASK_SORTS).default('-createdAt'),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type TaskParams = z.infer<typeof taskParamsSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
