import { Hono } from 'hono';
import {
  createGraphEdgeSchema,
  createGraphNodeSchema,
  reviewGraphEdgeSchema,
} from '../../schemas/index.js';
import { AppError } from '../../lib/errors.js';
import {
  createGraphEdge,
  createGraphNode,
  getGraphData,
  getNodeInspector,
  reviewGraphEdge,
  syncDeterministicGraph,
} from './graph.service.js';

export const graphRoutes = new Hono();

graphRoutes.get('/', async (c) => {
  const q = c.req.query();
  const data = await getGraphData({
    nodeTypes: q.nodeTypes,
    topic: q.topic,
    difficulty: q.difficulty,
    origin: q.origin,
    includePending: q.includePending === 'true',
    search: q.search,
  });
  return c.json({ data });
});

graphRoutes.post('/sync', async (c) => {
  const result = await syncDeterministicGraph();
  return c.json({ data: result });
});

graphRoutes.get('/nodes/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid node ID');
  const data = await getNodeInspector(id);
  return c.json({ data });
});

graphRoutes.post('/nodes', async (c) => {
  const body = await c.req.json();
  const parsed = createGraphNodeSchema.parse(body);
  const created = await createGraphNode(parsed);
  return c.json({ data: created }, 201);
});

graphRoutes.post('/edges', async (c) => {
  const body = await c.req.json();
  const parsed = createGraphEdgeSchema.parse(body);
  const created = await createGraphEdge(parsed);
  return c.json({ data: created }, 201);
});

graphRoutes.patch('/edges/:id/review', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid edge ID');
  const body = await c.req.json();
  const parsed = reviewGraphEdgeSchema.parse(body);
  const updated = await reviewGraphEdge(id, parsed.reviewState);
  return c.json({ data: updated });
});
