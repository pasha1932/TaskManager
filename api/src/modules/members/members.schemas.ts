import { z } from "zod";
import { idSchema } from "../../shared/id.js";

export const memberParamsSchema = z.object({
  memberId: idSchema,
});
export const transferOwnershipSchema = z.strictObject({
  userId: idSchema,
});
export const changeRoleSchema = z.strictObject({
  role: z.enum(["ADMIN", "MEMBER"]),
});

export type MemberParams = z.infer<typeof memberParamsSchema>;
export type ChangeRoleInput = z.infer<typeof changeRoleSchema>;
export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>;
