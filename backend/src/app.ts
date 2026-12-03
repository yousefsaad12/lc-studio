import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { errorHandler } from './lib/errors.js';
import { problemsRoutes } from './modules/problems/problems.routes.js';
import { attemptsRoutes } from './modules/attempts/attempts.routes.js';
import { commentsRoutes } from './modules/comments/comments.routes.js';
import { reviewsRoutes } from './modules/reviews/reviews.routes.js';
import { analyticsRoutes } from './modules/analytics/analytics.routes.js';
import { graphRoutes } from './modules/graph/graph.routes.js';
import { aiRoutes } from './modules/ai/ai.routes.js';
import { importsRoutes } from './modules/imports/imports.routes.js';
import { settingsRoutes } from './modules/settings/settings.routes.js';

export function createApp() {
  const app = new Hono();

  app.use(
    '/api/*',
    cors({
      origin: ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.onError(errorHandler);

  app.get('/api/health', (c) => c.json({ status: 'ok', timestamp: new Date().toISOString() }));

  app.route('/api/problems', problemsRoutes);
  app.route('/api/attempts', attemptsRoutes);
  app.route('/api/comments', commentsRoutes);
  app.route('/api/reviews', reviewsRoutes);
  app.route('/api/analytics', analyticsRoutes);
  app.route('/api/graph', graphRoutes);
  app.route('/api/ai', aiRoutes);
  app.route('/api/imports', importsRoutes);
  app.route('/api/settings', settingsRoutes);

  return app;
}
