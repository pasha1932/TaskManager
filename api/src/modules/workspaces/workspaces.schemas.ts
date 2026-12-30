import {z} from "zod";

export const createWorkspaceSchema = z.strictObject({
  name: z.string().trim().min(1).max(100)
})
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;

export const updateWorkspaceSchema = z.strictObject({
  name: z.string().trim().min(1).max(100)
})

export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
