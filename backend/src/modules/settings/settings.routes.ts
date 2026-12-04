import { Hono } from 'hono';
import { updatePreferenceSchema } from '../../schemas/index.js';
import { parseJson } from '../../lib/http.js';
import { getAllPreferences, savePreference } from './settings.service.js';

export const settingsRoutes = new Hono();

settingsRoutes.get('/', async (c) => {
  const data = await getAllPreferences();
  return c.json({ data });
});

settingsRoutes.put('/', async (c) => {
  const parsed = await parseJson(c, updatePreferenceSchema);
  const data = await savePreference(parsed.key, parsed.value);
  return c.json({ data });
});
