import { Hono } from 'hono';
import {
  completeReviewSchema,
  createReviewSchema,
  scheduleReviewSchema,
} from '../../schemas/index.js';
import { AppError } from '../../lib/errors.js';
import {
  completeReview,
  createReview,
  dismissReview,
  listReviewsQueue,
  scheduleReview,
} from './reviews.service.js';

export const reviewsRoutes = new Hono();

reviewsRoutes.get('/', async (c) => {
  const status = c.req.query('status') || undefined;
  const problemIdRaw = c.req.query('problemId');
  const problemId = problemIdRaw ? Number.parseInt(problemIdRaw, 10) : undefined;
  const data = await listReviewsQueue({ status, problemId });
  return c.json({ data });
});

reviewsRoutes.post('/schedule', async (c) => {
  const parsed = scheduleReviewSchema.parse(await c.req.json());
  const data = await scheduleReview(parsed);
  return c.json({ data }, 201);
});

reviewsRoutes.post('/complete', async (c) => {
  const parsed = completeReviewSchema.parse(await c.req.json());
  const data = await completeReview(parsed);
  return c.json({ data });
});

reviewsRoutes.post('/dismiss', async (c) => {
  const body = (await c.req.json()) as { problemId?: number };
  const problemId = Number(body.problemId);
  if (!problemId || Number.isNaN(problemId)) {
    throw new AppError(400, 'INVALID_ID', 'Valid problemId is required');
  }
  const data = await dismissReview(problemId);
  return c.json({ data });
});

reviewsRoutes.post('/', async (c) => {
  const parsed = createReviewSchema.parse(await c.req.json());
  const data = await createReview(parsed);
  return c.json({ data }, 201);
});
