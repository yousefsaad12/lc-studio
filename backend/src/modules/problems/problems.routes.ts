import { Hono } from 'hono';
import {
  bulkUpdateProblemsSchema,
  createProblemSchema,
  listProblemsQuerySchema,
  updateProblemSchema,
} from './problems.schema.js';
import { parseIdParam, parseJson, parseQuery } from '../../lib/http.js';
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

export const problemsRoutes = new Hono()
  .get('/topics', async (c) => {
    const topics = await listTopics();
    return c.json({ data: topics });
  })
  .get('/by-topic', async (c) => {
    const data = await listProblemsByTopic();
    return c.json({ data });
  })
  .get('/', async (c) => {
    const query = parseQuery(c, listProblemsQuerySchema);
    const data = await listProblems(query);
    return c.json({ data });
  })
  .post('/', async (c) => {
    const parsed = await parseJson(c, createProblemSchema);
    const created = await createProblem(parsed);
    return c.json({ data: created }, 201);
  })
  .post('/bulk', async (c) => {
    const parsed = await parseJson(c, bulkUpdateProblemsSchema);
    const result = await bulkUpdateProblems(parsed);
    return c.json({ data: result });
  })
  .get('/:id', async (c) => {
    const id = parseIdParam(c, 'id', 'problem');
    const detail = await getProblemDetail(id);
    return c.json({ data: detail });
  })
  .patch('/:id', async (c) => {
    const id = parseIdParam(c, 'id', 'problem');
    const parsed = await parseJson(c, updateProblemSchema);
    const updated = await updateProblem(id, parsed);
    return c.json({ data: updated });
  })
  .delete('/:id', async (c) => {
    const id = parseIdParam(c, 'id', 'problem');
    const result = await deleteProblem(id);
    return c.json({ data: result });
  });
