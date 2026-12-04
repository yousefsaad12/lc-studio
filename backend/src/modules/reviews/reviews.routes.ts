import { Hono } from "hono";
import {
  completeReviewSchema,
  createReviewSchema,
  dismissReviewSchema,
  scheduleAllReviewsSchema,
  scheduleReviewSchema,
} from "./reviews.schema.js";
import { parseJson } from "../../lib/http.js";
import {
  completeReview,
  createReview,
  dismissReview,
  listReviewsQueue,
  scheduleAllUnscheduled,
  scheduleReview,
} from "./reviews.service.js";

export const reviewsRoutes = new Hono()
  .get("/", async (c) => {
    const status = c.req.query("status") || undefined;
    const problemIdRaw = c.req.query("problemId");
    const problemId = problemIdRaw
      ? Number.parseInt(problemIdRaw, 10)
      : undefined;
    const data = await listReviewsQueue({ status, problemId });
    return c.json({ data });
  })
  .post("/schedule", async (c) => {
    const parsed = await parseJson(c, scheduleReviewSchema);
    const data = await scheduleReview(parsed);
    return c.json({ data }, 201);
  })
  .post('/schedule-all', async (c) => {
    let maxPerDay = 2;
    try {
      const parsed = scheduleAllReviewsSchema.parse(await c.req.json());
      maxPerDay = parsed.maxPerDay;
    } catch {
      // allow empty body with default maxPerDay=2
    }
    const data = await scheduleAllUnscheduled(maxPerDay);
    return c.json({ data });
  })
  .post("/complete", async (c) => {
    const parsed = await parseJson(c, completeReviewSchema);
    const data = await completeReview(parsed);
    return c.json({ data });
  })
  .post("/dismiss", async (c) => {
    const parsed = await parseJson(c, dismissReviewSchema);
    const data = await dismissReview(parsed.problemId);
    return c.json({ data });
  })
  .post("/", async (c) => {
    const parsed = await parseJson(c, createReviewSchema);
    const data = await createReview(parsed);
    return c.json({ data }, 201);
  });
