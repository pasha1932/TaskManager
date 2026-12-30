import { z } from "zod";

export const taskFormSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(10000),
  projectId: z.string().min(1, "Choose a project"),
  status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
  dueDate: z.string(),
  assigneeId: z.string(),
});
export type TaskFormValues = z.infer<typeof taskFormSchema>;
