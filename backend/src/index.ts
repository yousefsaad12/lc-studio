import { serve } from '@hono/node-server';
import { env } from './config/env.js';
import { createApp } from './app.js';

const app = createApp();

console.log(`[API] LeetCode Learning Tracker listening on http://localhost:${env.PORT}`);

serve({
  fetch: app.fetch,
  port: env.PORT,
});
