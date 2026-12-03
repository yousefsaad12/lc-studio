import { serve } from '@hono/node-server';
import { createApp } from './app.js';

const port = Number.parseInt(process.env.PORT ?? '3001', 10);
const app = createApp();

console.log(`[API] LeetCode Learning Tracker listening on http://localhost:${port}`);

serve({
  fetch: app.fetch,
  port,
});
