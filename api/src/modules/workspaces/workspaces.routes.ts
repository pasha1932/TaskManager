import { Router } from "express";
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspace,
  listMyWorkspaces,
  toWorkspaceDto,
  updateWorkspace,
} from "./workspaces.service.js";
import { authorize } from "../../middlewares/authorize.js";
import { validate } from "../../middlewares/validate.js";
import {
  type CreateWorkspaceInput,
  createWorkspaceSchema,
  type UpdateWorkspaceInput,
  updateWorkspaceSchema,
} from "./workspaces.schemas.js";
import { createMembersRouter } from "../members/members.routes.js";
import { createInvitationsRouter } from "../invitations/invitations.routes.js";
import { transferOwnershipSchema, type TransferOwnershipInput } from "../members/members.schemas.js";
import { transferOwnership } from "../members/members.service.js";
import { createProjectsRouter } from "../projects/projects.routes.js";
import { createTasksRouter } from "../tasks/tasks.routes.js";
import { createAuditRouter } from "../audit/audit.routes.js";

export function createWorkspaceRouter() {
  const router = Router({ mergeParams: true });
  router.use('/members', createMembersRouter());
  router.use('/invitations', createInvitationsRouter());
  router.use('/projects', createProjectsRouter());
  router.use('/tasks', createTasksRouter());
  router.use('/audit', createAuditRouter());

  router.get("/", async (_req, res) => {
    const { workspaceId, role } = res.locals.membership;
    const workspace = await getWorkspace(workspaceId);
    res.json({ data: toWorkspaceDto(workspace, role) });
  });

  router.patch('/', authorize('workspace:update'), validate({body: updateWorkspaceSchema}), async (req, res) => {
    const {workspaceId, role} =res.locals.membership;
    const workspace = await updateWorkspace(workspaceId, req.body as UpdateWorkspaceInput);
    res.json({data: toWorkspaceDto(workspace, role)})
  })

  router.delete("/", authorize("workspace:delete"), async (_req, res) => {
    await deleteWorkspace(res.locals.membership.workspaceId);
    res.status(204).end();
  });

  router.post('/transfer-ownership', authorize('workspace:transferOwnership'), validate({body: transferOwnershipSchema}), async (req, res) => {
    const {userId} = req.body as TransferOwnershipInput;
    const data = await transferOwnership(
      res.locals.membership.workspaceId,
      res.locals.userId, userId
    )
    res.json({data})
  })

  return router;
}

export function createWorkspacesRouter() {
  const router = Router();

  router.get("/", async (_req, res) => {
    const data = await listMyWorkspaces(res.locals.userId);
    res.json({ data });
  });

  router.post(
    "/",
    validate({ body: createWorkspaceSchema }),
    async (req, res) => {
      const { workspace, role } = await createWorkspace(
        res.locals.userId,
        req.body as CreateWorkspaceInput,
      );
      res.status(201).json({ data: toWorkspaceDto(workspace, role) });
    },
  );

  return router;
}
