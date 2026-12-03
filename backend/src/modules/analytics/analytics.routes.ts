import { Hono } from 'hono';
import { getAnalyticsOverview, getDashboardData, getWeeklyAnalytics } from './analytics.service.js';

export const analyticsRoutes = new Hono();

analyticsRoutes.get('/dashboard', async (c) => {
  const data = await getDashboardData();
  return c.json({ data });
});

analyticsRoutes.get('/overview', async (c) => {
  const data = await getAnalyticsOverview();
  return c.json({ data });
});

analyticsRoutes.get('/weekly', async (c) => {
  const weekStart = c.req.query('weekStart') || undefined;
  const data = await getWeeklyAnalytics(weekStart);
  return c.json({ data });
});
