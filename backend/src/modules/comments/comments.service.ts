import { prisma } from '../../db/index.js';
import { AppError } from '../../lib/errors.js';
import type { CreateCommentInput, UpdateCommentInput } from '../../schemas/index.js';
import { markGraphDirty } from '../graph/graph.service.js';

export async function listComments(filters: {
  problemId?: number;
  category?: string;
  search?: string;
  limit: number;
}) {
  return prisma.comment.findMany({
    where: {
      ...(filters.problemId ? { problemId: filters.problemId } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.search ? { content: { contains: filters.search } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: filters.limit,
    include: {
      problem: {
        select: { id: true, leetcodeNumber: true, title: true, difficulty: true, status: true },
      },
      attempt: {
        select: { id: true, outcome: true, attemptedAt: true },
      },
    },
  });
}

export async function createComment(input: CreateCommentInput) {
  const problem = await prisma.problem.findUnique({ where: { id: input.problemId } });
  if (!problem) {
    throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${input.problemId} not found`);
  }

  const created = await prisma.comment.create({
    data: {
      problemId: input.problemId,
      attemptId: input.attemptId ?? null,
      category: input.category,
      content: input.content,
      source: 'USER',
    },
    include: {
      problem: { select: { id: true, title: true, leetcodeNumber: true } },
    },
  });

  markGraphDirty();
  return created;
}

export async function updateComment(id: number, input: UpdateCommentInput) {
  const existing = await prisma.comment.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'COMMENT_NOT_FOUND', `Comment #${id} not found`);

  const updated = await prisma.comment.update({
    where: { id },
    data: {
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
    },
  });

  markGraphDirty();
  return updated;
}

export async function deleteComment(id: number) {
  const existing = await prisma.comment.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'COMMENT_NOT_FOUND', `Comment #${id} not found`);

  await prisma.comment.delete({ where: { id } });
  markGraphDirty();
  return { deleted: true, id };
}
