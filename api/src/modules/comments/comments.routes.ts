import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { createComment, deleteComment, listComments, updateComment } from "./comments.service.js";
import { type PaginationQuery, paginationQuerySchema } from "../../shared/pagination.js";
import { authorize } from "../../middlewares/authorize.js";
import { type CommentParams, commentParamsSchema, type CreateCommentInput, createCommentSchema, type UpdateCommentInput, updateCommentSchema } from "./comments.schemas.js";

export function createCommentsRouter() {
  const router = Router({ mergeParams: true });

  router.get('/', validate({ query: paginationQuerySchema}), async (_req, res) => {
    const result = await listComments(res.locals.task, res.locals.query as PaginationQuery);
    res.json(result);
  });

  router.post('/', authorize('comment:create'), validate({ body: createCommentSchema }), async (req, res) => {
    const data = await createComment(res.locals.task, res.locals.userId, req.body as CreateCommentInput);
    res.status(201).json({ data });
  });

  router.patch('/:commentId', validate({ params: commentParamsSchema, body: updateCommentSchema }), async (req, res) => {
    const { commentId } = res.locals.params as CommentParams;
    const data = await updateComment(res.locals.task, res.locals.userId, commentId, req.body as UpdateCommentInput);
    res.json({ data });
  });

  router.delete('/:commentId', validate({ params: commentParamsSchema }), async (_req, res) => {
    const { commentId } = res.locals.params as CommentParams;
    await deleteComment(res.locals.task, res.locals.membership, commentId);
    res.status(204).end();
  });

  return router;
}