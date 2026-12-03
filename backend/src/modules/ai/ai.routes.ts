import { Hono } from 'hono';
import { prisma } from '../../db/index.js';
import { reviewInsightSchema, triggerAIAnalysisSchema } from '../../shared/index.js';
import { AppError } from '../../lib/errors.js';
import { getAIProvider, listAIProviders } from './ai.provider.js';
import { cancelAIAnalysis, triggerAIAnalysis } from './ai.service.js';

export const aiRoutes = new Hono();

// Spawning `gemini --version` takes ~2s, so cache the health result and
// refresh it in the background instead of blocking every request.
const HEALTH_TTL_MS = 5 * 60_000;
let healthCache: { key: string; at: number; value: unknown[] } | null = null;
let healthInFlight: Promise<unknown[]> | null = null;

async function computeHealth(cfg: Record<string, unknown>) {
  const list = listAIProviders();
  return Promise.all(list.map((p) => getAIProvider(p.id).checkHealth(cfg)));
}

async function getProviderHealth(force = false) {
  const pref = await prisma.userPreference.findUnique({ where: { key: 'ai_config' } });
  const cfg = pref ? (JSON.parse(pref.valueJson) as Record<string, unknown>) : {};
  const key = JSON.stringify(cfg);
  const fresh = healthCache && healthCache.key === key && Date.now() - healthCache.at < HEALTH_TTL_MS;

  if (!force && fresh && healthCache) return healthCache.value;

  if (!healthInFlight) {
    healthInFlight = computeHealth(cfg)
      .then((value) => {
        healthCache = { key, at: Date.now(), value };
        return value;
      })
      .finally(() => {
        healthInFlight = null;
      });
  }

  // Serve stale data immediately while refreshing, if we have any for this config
  if (!force && healthCache && healthCache.key === key) return healthCache.value;
  return healthInFlight;
}

// Warm the cache at startup so the first page load is instant
void getProviderHealth().catch(() => undefined);

aiRoutes.get('/providers', async (c) => {
  const force = c.req.query('refresh') === 'true';
  const health = await getProviderHealth(force);
  return c.json({ data: { providers: listAIProviders(), health } });
});

aiRoutes.get('/runs', async (c) => {
  const runs = await prisma.aIAnalysisRun.findMany({
    orderBy: { createdAt: 'desc' },
    take: 30,
    include: { _count: { select: { insights: true, edges: true } } },
  });
  return c.json({ data: runs });
});

aiRoutes.post('/analyze', async (c) => {
  const body = await c.req.json();
  const parsed = triggerAIAnalysisSchema.parse(body);
  const result = await triggerAIAnalysis(parsed);
  return c.json({ data: result }, 201);
});

aiRoutes.post('/runs/:id/cancel', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid run ID');
  const res = cancelAIAnalysis(id);
  return c.json({ data: res });
});

aiRoutes.get('/insights', async (c) => {
  const reviewState = c.req.query('reviewState');
  const category = c.req.query('category');
  const problemId = c.req.query('problemId');

  const insights = await prisma.learningInsight.findMany({
    where: {
      ...(reviewState ? { reviewState } : {}),
      ...(category ? { category } : {}),
      ...(problemId ? { problemId: Number.parseInt(problemId, 10) } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      problem: { select: { id: true, leetcodeNumber: true, title: true } },
      comment: { select: { id: true, content: true } },
    },
  });

  return c.json({ data: insights });
});

aiRoutes.patch('/insights/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid insight ID');

  const existing = await prisma.learningInsight.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'INSIGHT_NOT_FOUND', `Insight #${id} not found`);

  const body = await c.req.json();
  const parsed = reviewInsightSchema.parse(body);

  const updated = await prisma.learningInsight.update({
    where: { id },
    data: {
      reviewState: parsed.reviewState,
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined ? { description: parsed.description } : {}),
      ...(parsed.category !== undefined ? { category: parsed.category } : {}),
    },
  });

  return c.json({ data: updated });
});

aiRoutes.get('/weekly-reports', async (c) => {
  const reports = await prisma.weeklyReport.findMany({
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  return c.json({
    data: reports.map((r) => ({
      ...r,
      report: JSON.parse(r.reportJson),
    })),
  });
});
