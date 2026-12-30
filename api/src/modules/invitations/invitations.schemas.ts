import { z } from "zod";
import { idSchema } from "../../shared/id.js";

export const createInvitationSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER')
})

export const invitationParamsSchema = z.object({ invitationId: idSchema });

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type InvitationParams = z.infer<typeof invitationParamsSchema>;
