import { Hono } from 'hono';
import { createCommentSchema, updateCommentSchema } from '../../schemas/index.js';
import { AppError } from '../../lib/errors.js';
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
  const parsed = createCommentSchema.parse(await c.req.json());
  const data = await createComment(parsed);
  return c.json({ data }, 201);
});

commentsRoutes.patch('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid comment ID');
  const parsed = updateCommentSchema.parse(await c.req.json());
  const data = await updateComment(id, parsed);
  return c.json({ data });
});

commentsRoutes.delete('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid comment ID');
  const data = await deleteComment(id);
  return c.json({ data });
});
