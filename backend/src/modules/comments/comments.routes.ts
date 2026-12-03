import { Hono } from 'hono';
import { prisma } from '../../db/index.js';
import { createCommentSchema, updateCommentSchema } from '../../shared/index.js';
import { AppError } from '../../lib/errors.js';
import { markGraphDirty } from '../graph/graph.service.js';

export const commentsRoutes = new Hono();

commentsRoutes.get('/', async (c) => {
  const problemId = c.req.query('problemId');
  const category = c.req.query('category');
  const search = c.req.query('search');
  const limit = Math.min(200, Math.max(1, Number.parseInt(c.req.query('limit') ?? '100', 10)));

  const comments = await prisma.comment.findMany({
    where: {
      ...(problemId ? { problemId: Number.parseInt(problemId, 10) } : {}),
      ...(category ? { category } : {}),
      ...(search ? { content: { contains: search } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      problem: {
        select: { id: true, leetcodeNumber: true, title: true, difficulty: true, status: true },
      },
      attempt: {
        select: { id: true, outcome: true, attemptedAt: true },
      },
    },
  });

  return c.json({ data: comments });
});

commentsRoutes.post('/', async (c) => {
  const body = await c.req.json();
  const parsed = createCommentSchema.parse(body);

  const problem = await prisma.problem.findUnique({ where: { id: parsed.problemId } });
  if (!problem) {
    throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${parsed.problemId} not found`);
  }

  const created = await prisma.comment.create({
    data: {
      problemId: parsed.problemId,
      attemptId: parsed.attemptId ?? null,
      category: parsed.category,
      content: parsed.content,
      source: 'USER',
    },
    include: {
      problem: { select: { id: true, title: true, leetcodeNumber: true } },
    },
  });

  markGraphDirty();
  return c.json({ data: created }, 201);
});

commentsRoutes.patch('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid comment ID');

  const existing = await prisma.comment.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'COMMENT_NOT_FOUND', `Comment #${id} not found`);

  const body = await c.req.json();
  const parsed = updateCommentSchema.parse(body);

  const updated = await prisma.comment.update({
    where: { id },
    data: {
      ...(parsed.category !== undefined ? { category: parsed.category } : {}),
      ...(parsed.content !== undefined ? { content: parsed.content } : {}),
    },
  });

  markGraphDirty();
  return c.json({ data: updated });
});

commentsRoutes.delete('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid comment ID');

  const existing = await prisma.comment.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'COMMENT_NOT_FOUND', `Comment #${id} not found`);

  await prisma.comment.delete({ where: { id } });
  markGraphDirty();
  return c.json({ data: { deleted: true, id } });
});
