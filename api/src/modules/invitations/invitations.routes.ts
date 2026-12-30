import { Router } from "express";
import { authorize } from "../../middlewares/authorize.js";
import { acceptInvitation, createInvitation, listInvitations, revokeInvitation } from "./invitations.service.js";
import { validate } from "../../middlewares/validate.js";
import { type CreateInvitationInput, createInvitationSchema, type InvitationParams, invitationParamsSchema } from "./invitations.schemas.js";

export function createInvitationsRouter() {           // для scopedRouter
  const router = Router({ mergeParams: true });

  router.get('/', authorize('invitation:read'), async (_req, res) => {
    res.json({ data: await listInvitations(res.locals.membership.workspaceId) });
  });

  router.post('/', authorize('member:invite'), validate({ body: createInvitationSchema }), async (req, res) => {
    const result = await createInvitation(res.locals.membership.workspaceId, res.locals.membership, req.body as CreateInvitationInput);
    res.status(201).json({ data: result });
  });

  router.delete('/:invitationId', authorize('invitation:revoke'), validate({ params: invitationParamsSchema }), async (_req, res) => {
    const { invitationId } = res.locals.params as InvitationParams;
    await revokeInvitation(res.locals.membership.workspaceId, invitationId);
    res.status(204).end();
  });

  return router;
}

export function createAcceptRouter() {
  const router = Router();
  router.post('/:token/accept', async (req, res) => {
    const data = await acceptInvitation(res.locals.userId, req.params.token);
    res.json({ data });
  });
  return router;
}