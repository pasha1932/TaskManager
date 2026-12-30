import {z} from "zod";
import { idSchema } from "../../shared/id.js";
import { paginationQuerySchema } from "../../shared/pagination.js";

export const createProjectSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).optional()
})

export const projectParamsSchema = z.object({projectId: idSchema})
export const listProjectsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['active', 'archived', 'all']).default('active'),
  q: z.string().trim().max(100).optional()
});
export const updateProjectSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(2000).optional(),
}).refine((o) => Object.keys(o).length > 0, 'Nothing to update');

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type ProjectParams = z.infer<typeof projectParamsSchema>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
