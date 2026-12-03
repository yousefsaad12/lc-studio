import { Hono } from 'hono';
import { prisma } from '../../db/index.js';
import { z } from 'zod';

export const settingsRoutes = new Hono();

const updatePreferenceSchema = z.object({
  key: z.string().min(1).max(100),
  value: z.unknown(),
});

settingsRoutes.get('/', async (c) => {
  const prefs = await prisma.userPreference.findMany();
  const map: Record<string, unknown> = {};
  for (const p of prefs) {
    try {
      map[p.key] = JSON.parse(p.valueJson);
    } catch {
      map[p.key] = p.valueJson;
    }
  }
  return c.json({ data: map });
});

settingsRoutes.put('/', async (c) => {
  const body = await c.req.json();
  const parsed = updatePreferenceSchema.parse(body);

  const saved = await prisma.userPreference.upsert({
    where: { key: parsed.key },
    update: { valueJson: JSON.stringify(parsed.value) },
    create: { key: parsed.key, valueJson: JSON.stringify(parsed.value) },
  });

  return c.json({ data: { key: saved.key, value: JSON.parse(saved.valueJson) } });
});
