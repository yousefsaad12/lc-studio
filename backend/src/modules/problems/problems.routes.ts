import { Hono } from 'hono';
import {
  bulkUpdateProblemsSchema,
  createProblemSchema,
  updateProblemSchema,
} from '../../schemas/index.js';
import { AppError } from '../../lib/errors.js';
import {
  bulkUpdateProblems,
  createProblem,
  deleteProblem,
  getProblemDetail,
  listProblems,
  listProblemsByTopic,
  listTopics,
  updateProblem,
} from './problems.service.js';

export const problemsRoutes = new Hono();

problemsRoutes.get('/topics', async (c) => {
  const topics = await listTopics();
  return c.json({ data: topics });
});

problemsRoutes.get('/by-topic', async (c) => {
  const data = await listProblemsByTopic();
  return c.json({ data });
});

problemsRoutes.get('/', async (c) => {
  const q = c.req.query();
  const data = await listProblems({
    search: q.search,
    difficulty: q.difficulty,
    status: q.status,
    topic: q.topic,
    needsReview: q.needsReview,
    independent: q.independent,
    sortBy: q.sortBy,
    sortDir: q.sortDir === 'asc' ? 'asc' : 'desc',
    page: q.page ? Number.parseInt(q.page, 10) : 1,
    pageSize: q.pageSize ? Number.parseInt(q.pageSize, 10) : 50,
  });
  return c.json({ data });
});

problemsRoutes.post('/', async (c) => {
  const body = await c.req.json();
  const parsed = createProblemSchema.parse(body);
  const created = await createProblem(parsed);
  return c.json({ data: created }, 201);
});

problemsRoutes.post('/bulk', async (c) => {
  const body = await c.req.json();
  const parsed = bulkUpdateProblemsSchema.parse(body);
  const result = await bulkUpdateProblems(parsed);
  return c.json({ data: result });
});

problemsRoutes.get('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid problem ID');
  const detail = await getProblemDetail(id);
  return c.json({ data: detail });
});

problemsRoutes.patch('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid problem ID');
  const body = await c.req.json();
  const parsed = updateProblemSchema.parse(body);
  const updated = await updateProblem(id, parsed);
  return c.json({ data: updated });
});

problemsRoutes.delete('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid problem ID');
  const result = await deleteProblem(id);
  return c.json({ data: result });
});
