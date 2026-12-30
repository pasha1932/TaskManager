import { z } from "zod";
import { idSchema } from "../../shared/id.js";

export const createCommentSchema = z.strictObject({ body: z.string().trim().min(1).max(5000) });
export const commentParamsSchema = z.object({ commentId: idSchema });
export const updateCommentSchema = createCommentSchema;  
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type CommentParams = z.infer<typeof commentParamsSchema>;
