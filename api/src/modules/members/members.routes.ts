import { Router } from "express";
import { changeRole, leave, listMembers, removeMember } from "./members.service.js";
import { authorize } from "../../middlewares/authorize.js";
import { validate } from "../../middlewares/validate.js";
import { type ChangeRoleInput, changeRoleSchema, type MemberParams, memberParamsSchema } from "./members.schemas.js";

export function createMembersRouter() {
  const router = Router({mergeParams: true});

  router.get('/', async (_req, res) => {
    const data = await listMembers(
      res.locals.membership.workspaceId
    );

    res.json({data});
  })

  router.post('/leave', async (_req, res) => {
    const {workspaceId} = res.locals.membership;
    await leave(workspaceId, res.locals.membership);
    res.status(204).end()
  })

  router.patch('/:memberId', authorize('member:changeRole'), validate({params: memberParamsSchema, body: changeRoleSchema}), async (req, res) => {
    const {memberId} = res.locals.params as MemberParams;
    const {role} = req.body as ChangeRoleInput;
    const data = await changeRole(res.locals.membership.workspaceId, res.locals.userId, memberId, role);
      res.json({ data });
  })

  router.delete('/:memberId', authorize('member:remove'), validate({ params: memberParamsSchema}), async (_req, res) => {
    const {memberId} = res.locals.params as MemberParams;
    await removeMember(res.locals.membership.workspaceId, res.locals.membership, memberId);
    res.status(204).end();
  });

  return router;
}