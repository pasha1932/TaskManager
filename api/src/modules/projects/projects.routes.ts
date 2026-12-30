import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { type ListProjectsQuery, listProjectsQuerySchema, projectParamsSchema, type ProjectParams, createProjectSchema, type CreateProjectInput, updateProjectSchema, type UpdateProjectInput } from "./projects.schemas.js";
import { archiveProject, createProject, deleteProject, getProjectOrThrow, listProjects, toProjectDto, unarchiveProject, updateProject } from "./projects.service.js";
import { authorize } from "../../middlewares/authorize.js";

export function createProjectsRouter() {
  const router = Router({ mergeParams: true });

  router.get('/', validate({query: listProjectsQuerySchema}), async (_req, res) => {
    const query = res.locals.query as ListProjectsQuery;
    const projects = await listProjects(res.locals.membership.workspaceId, query);
    res.json(projects)
  });

  router.get('/:projectId', validate({params: projectParamsSchema}), async (_req, res) => {
    const {projectId} = res.locals.params as ProjectParams;
    const project = await getProjectOrThrow(res.locals.membership.workspaceId, projectId);
    res.json({ data: toProjectDto(project) }); 
  });

  router.post('/', authorize('project:create'), validate({body: createProjectSchema}), async (req, res) => {
    const project = await createProject(
      res.locals.membership.workspaceId,
      req.body as CreateProjectInput,
      res.locals.userId
    );
    res.status(201).json({data: toProjectDto(project)})
  })

  router.patch('/:projectId', authorize('project:update'), validate({ params: projectParamsSchema, body: updateProjectSchema}), async (req, res) => {
    const { projectId } = res.locals.params as ProjectParams;
    const project = await updateProject(res.locals.membership.workspaceId, projectId, req.body as UpdateProjectInput, res.locals.userId);
    res.json({ data: toProjectDto(project) });
  });

  router.post('/:projectId/archive', authorize('project:archive'), validate({ params: projectParamsSchema }), async (_req, res) => {
    const { projectId } = res.locals.params as ProjectParams;
    const project = await archiveProject(res.locals.membership.workspaceId, projectId, res.locals.userId);
    res.json({ data: toProjectDto(project) });
  });

  router.post('/:projectId/unarchive', authorize('project:archive'), validate({ params: projectParamsSchema }), async (_req, res) => {
    const { projectId } = res.locals.params as ProjectParams;
    const project = await unarchiveProject(res.locals.membership.workspaceId, projectId, res.locals.userId);
    res.json({ data: toProjectDto(project) });
  });

  router.delete('/:projectId', authorize('project:delete'), validate({ params: projectParamsSchema}), async (_req, res) => {
    const { projectId } = res.locals.params as ProjectParams;
    await deleteProject(res.locals.membership.workspaceId, projectId, res.locals.userId);
    res.status(204).end();
  });

  return router;
}