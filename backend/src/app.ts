import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';
import { env } from './config/env.js';
import { errorHandler } from './lib/errors.js';
import { notFoundHandler } from './lib/http.js';
import { problemsRoutes } from './modules/problems/problems.routes.js';
import { attemptsRoutes } from './modules/attempts/attempts.routes.js';
import { commentsRoutes } from './modules/comments/comments.routes.js';
import { reviewsRoutes } from './modules/reviews/reviews.routes.js';
import { analyticsRoutes } from './modules/analytics/analytics.routes.js';
import { importsRoutes } from './modules/imports/imports.routes.js';
import { settingsRoutes } from './modules/settings/settings.routes.js';

export function createApp() {
  const app = new Hono();

  if (env.NODE_ENV !== 'test') {
    app.use('*', logger());
  }

  app.use('*', secureHeaders());

  app.use(
    '/api/*',
    cors({
      origin: env.CORS_ORIGINS,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.notFound(notFoundHandler);
  app.onError(errorHandler);

  app.get('/api/health', (c) => c.json({ status: 'ok', timestamp: new Date().toISOString() }));

  app.route('/api/problems', problemsRoutes);
  app.route('/api/attempts', attemptsRoutes);
  app.route('/api/comments', commentsRoutes);
  app.route('/api/reviews', reviewsRoutes);
  app.route('/api/analytics', analyticsRoutes);
  app.route('/api/imports', importsRoutes);
  app.route('/api/settings', settingsRoutes);

  return app;
}
