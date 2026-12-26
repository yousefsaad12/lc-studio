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
import { companiesRoutes } from './modules/companies/companies.routes.js';

export function createApp() {
  const base = new Hono();

  if (env.NODE_ENV !== 'test') {
    base.use('*', logger());
  }

  base.use('*', secureHeaders());

  base.use(
    '/api/*',
    cors({
      origin: env.CORS_ORIGINS,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    })
  );

  base.notFound(notFoundHandler);
  base.onError(errorHandler);

  return base
    .get('/api/health', (c) => c.json({ status: 'ok', timestamp: new Date().toISOString() }))
    .route('/api/problems', problemsRoutes)
    .route('/api/companies', companiesRoutes)
    .route('/api/attempts', attemptsRoutes)
    .route('/api/comments', commentsRoutes)
    .route('/api/reviews', reviewsRoutes)
    .route('/api/analytics', analyticsRoutes)
    .route('/api/imports', importsRoutes)
    .route('/api/settings', settingsRoutes);
}

export type AppType = ReturnType<typeof createApp>;
