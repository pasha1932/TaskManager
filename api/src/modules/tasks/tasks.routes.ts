import { Router } from "express";
import { authorize } from "../../middlewares/authorize.js";
import { validate } from "../../middlewares/validate.js";
import {
  createTask,
  deleteTask,
  getTaskOrThrow,
  listTasks,
  toTaskDto,
  updateTask,
} from "./tasks.service.js";
import {
  type CreateTaskInput,
  createTaskSchema,
  type ListTasksQuery,
  listTasksQuerySchema,
  type TaskParams,
  taskParamsSchema,
  type UpdateTaskInput,
  updateTaskSchema,
} from "./tasks.schemas.js";
import { createCommentsRouter } from "../comments/comments.routes.js";
import { loadTask } from "./load-task.js";
import { listTaskHistory } from "../audit/audit.service.js";
import {
  type PaginationQuery,
  paginationQuerySchema,
} from "../../shared/pagination.js";

export function createTasksRouter() {
  const router = Router({ mergeParams: true });

  router.use("/:taskId/comments", loadTask, createCommentsRouter());

  router.post(
    "/",
    authorize("task:create"),
    validate({ body: createTaskSchema }),
    async (req, res) => {
      const task = await createTask(
        res.locals.membership.workspaceId,
        res.locals.userId,
        req.body as CreateTaskInput,
      );
      res.status(201).json({ data: toTaskDto(task) });
    },
  );

  router.get(
    "/",
    validate({ query: listTasksQuerySchema }),
    async (_req, res) => {
      const tasks = await listTasks(
        res.locals.membership.workspaceId,
        res.locals.userId,
        res.locals.query as ListTasksQuery,
      );
      res.json(tasks);
    },
  );

  router.get(
    "/:taskId",
    validate({ params: taskParamsSchema }),
    async (_req, res) => {
      const { taskId } = res.locals.params as TaskParams;
      const task = await getTaskOrThrow(
        res.locals.membership.workspaceId,
        taskId,
      );
      res.json({ data: toTaskDto(task) });
    },
  );

  router.patch(
    "/:taskId",
    authorize("task:update"),
    validate({ params: taskParamsSchema, body: updateTaskSchema }),
    async (req, res) => {
      const { taskId } = res.locals.params as TaskParams;
      const task = await updateTask(
        res.locals.membership.workspaceId,
        res.locals.userId,
        taskId,
        req.body as UpdateTaskInput,
      );
      res.json({ data: toTaskDto(task) });
    },
  );

  router.delete(
    "/:taskId",
    validate({ params: taskParamsSchema }),
    async (_req, res) => {
      // без authorize
      const { taskId } = res.locals.params as TaskParams;
      await deleteTask(
        res.locals.membership.workspaceId,
        res.locals.membership,
        taskId,
      );
      res.status(204).end();
    },
  );

  router.get(
    "/:taskId/history",
    loadTask,
    validate({ query: paginationQuerySchema }),
    async (_req, res) => {
      const result = await listTaskHistory(
        res.locals.task,
        res.locals.query as PaginationQuery,
      );
      res.json(result);
    },
  );

  return router;
}
