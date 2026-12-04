import { Hono } from 'hono';
import {
  completeReviewSchema,
  createReviewSchema,
  dismissReviewSchema,
  scheduleReviewSchema,
} from '../../schemas/index.js';
import { parseJson } from '../../lib/http.js';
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
  const parsed = await parseJson(c, scheduleReviewSchema);
  const data = await scheduleReview(parsed);
  return c.json({ data }, 201);
});

reviewsRoutes.post('/complete', async (c) => {
  const parsed = await parseJson(c, completeReviewSchema);
  const data = await completeReview(parsed);
  return c.json({ data });
});

reviewsRoutes.post('/dismiss', async (c) => {
  const parsed = await parseJson(c, dismissReviewSchema);
  const data = await dismissReview(parsed.problemId);
  return c.json({ data });
});

reviewsRoutes.post('/', async (c) => {
  const parsed = await parseJson(c, createReviewSchema);
  const data = await createReview(parsed);
  return c.json({ data }, 201);
});
