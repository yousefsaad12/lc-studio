import { Hono } from 'hono';
import { createAttemptSchema, upsertLatestAttemptSchema } from '../../schemas/index.js';
import { parseIdParam, parseJson } from '../../lib/http.js';
import {
  createAttempt,
  deleteAttempt,
  upsertLatestAttempt,
} from './attempts.service.js';

export const attemptsRoutes = new Hono();

attemptsRoutes.post('/', async (c) => {
  const parsed = await parseJson(c, createAttemptSchema);
  const data = await createAttempt(parsed);
  return c.json({ data }, 201);
});

attemptsRoutes.put('/latest/:problemId', async (c) => {
  const problemId = parseIdParam(c, 'problemId', 'problem');
  const parsed = await parseJson(c, upsertLatestAttemptSchema);
  const data = await upsertLatestAttempt(problemId, parsed);
  return c.json({ data });
});

attemptsRoutes.delete('/:id', async (c) => {
  const id = parseIdParam(c, 'id', 'attempt');
  const data = await deleteAttempt(id);
  return c.json({ data });
});
