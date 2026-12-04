import { prisma } from '../../db/index.js';

export async function getAllPreferences(): Promise<Record<string, unknown>> {
  const prefs = await prisma.userPreference.findMany();
  const map: Record<string, unknown> = {};
  for (const p of prefs) {
    try {
      map[p.key] = JSON.parse(p.valueJson);
    } catch {
      map[p.key] = p.valueJson;
    }
  }
  return map;
}

export async function savePreference(key: string, value: unknown) {
  const saved = await prisma.userPreference.upsert({
    where: { key },
    update: { valueJson: JSON.stringify(value) },
    create: { key, valueJson: JSON.stringify(value) },
  });
  return { key: saved.key, value: JSON.parse(saved.valueJson) as unknown };
}
