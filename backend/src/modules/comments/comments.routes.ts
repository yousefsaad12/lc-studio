import { Hono } from 'hono';
import { createCommentSchema, updateCommentSchema } from '../../schemas/index.js';
import { parseIdParam, parseJson } from '../../lib/http.js';
import {
  createComment,
  deleteComment,
  listComments,
  updateComment,
} from './comments.service.js';

export const commentsRoutes = new Hono();

commentsRoutes.get('/', async (c) => {
  const problemIdRaw = c.req.query('problemId');
  const problemId = problemIdRaw ? Number.parseInt(problemIdRaw, 10) : undefined;
  const category = c.req.query('category') || undefined;
  const search = c.req.query('search') || undefined;
  const limit = Math.min(200, Math.max(1, Number.parseInt(c.req.query('limit') ?? '100', 10)));

  const data = await listComments({ problemId, category, search, limit });
  return c.json({ data });
});

commentsRoutes.post('/', async (c) => {
  const parsed = await parseJson(c, createCommentSchema);
  const data = await createComment(parsed);
  return c.json({ data }, 201);
});

commentsRoutes.patch('/:id', async (c) => {
  const id = parseIdParam(c, 'id', 'comment');
  const parsed = await parseJson(c, updateCommentSchema);
  const data = await updateComment(id, parsed);
  return c.json({ data });
});

commentsRoutes.delete('/:id', async (c) => {
  const id = parseIdParam(c, 'id', 'comment');
  const data = await deleteComment(id);
  return c.json({ data });
});
