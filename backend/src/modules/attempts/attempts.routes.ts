import { Hono } from 'hono';
import { createAttemptSchema } from '../../schemas/index.js';
import { AppError } from '../../lib/errors.js';
import {
  createAttempt,
  deleteAttempt,
  upsertLatestAttempt,
  type UpsertLatestAttemptInput,
} from './attempts.service.js';

export const attemptsRoutes = new Hono();

attemptsRoutes.post('/', async (c) => {
  const parsed = createAttemptSchema.parse(await c.req.json());
  const data = await createAttempt(parsed);
  return c.json({ data }, 201);
});

attemptsRoutes.put('/latest/:problemId', async (c) => {
  const problemId = Number.parseInt(c.req.param('problemId'), 10);
  if (Number.isNaN(problemId)) throw new AppError(400, 'INVALID_ID', 'Invalid problem ID');
  const body = (await c.req.json()) as UpsertLatestAttemptInput;
  const data = await upsertLatestAttempt(problemId, body);
  return c.json({ data });
});

attemptsRoutes.delete('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid attempt ID');
  const data = await deleteAttempt(id);
  return c.json({ data });
});
