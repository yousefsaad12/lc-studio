import { Hono } from 'hono';
import { prisma } from '../../db/index.js';
import { createAttemptSchema } from '../../shared/index.js';
import { AppError } from '../../lib/errors.js';

export const attemptsRoutes = new Hono();

attemptsRoutes.get('/', async (c) => {
  const problemId = c.req.query('problemId');
  const limit = Math.min(200, Math.max(1, Number.parseInt(c.req.query('limit') ?? '50', 10)));

  const attempts = await prisma.attempt.findMany({
    where: problemId ? { problemId: Number.parseInt(problemId, 10) } : undefined,
    orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
    take: limit,
    include: {
      problem: {
        select: { id: true, leetcodeNumber: true, title: true, difficulty: true, status: true },
      },
    },
  });

  return c.json({ data: attempts });
});

attemptsRoutes.post('/', async (c) => {
  const body = await c.req.json();
  const parsed = createAttemptSchema.parse(body);

  const problem = await prisma.problem.findUnique({ where: { id: parsed.problemId } });
  if (!problem) {
    throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${parsed.problemId} not found`);
  }

  const computedTotal =
    parsed.totalTimeMin ??
    (parsed.readingTimeMin !== undefined ||
    parsed.thinkingTimeMin !== undefined ||
    parsed.codingTimeMin !== undefined ||
    parsed.debugTimeMin !== undefined
      ? (parsed.readingTimeMin ?? 0) +
        (parsed.thinkingTimeMin ?? 0) +
        (parsed.codingTimeMin ?? 0) +
        (parsed.debugTimeMin ?? 0)
      : null);

  const attemptedAt = parsed.attemptedAt ? new Date(parsed.attemptedAt) : new Date();

  const attempt = await prisma.$transaction(async (tx) => {
    const created = await tx.attempt.create({
      data: {
        problemId: parsed.problemId,
        attemptedAt,
        outcome: parsed.outcome,
        solvingMode: parsed.solvingMode,
        solvedIndependently: parsed.solvedIndependently,
        usedHints: parsed.usedHints,
        usedEditorial: parsed.usedEditorial,
        submitCount: parsed.submitCount,
        readingTimeMin: parsed.readingTimeMin ?? null,
        thinkingTimeMin: parsed.thinkingTimeMin ?? null,
        codingTimeMin: parsed.codingTimeMin ?? null,
        debugTimeMin: parsed.debugTimeMin ?? null,
        totalTimeMin: computedTotal,
        initialApproach: parsed.initialApproach ?? null,
        finalApproach: parsed.finalApproach ?? null,
        timeComplexity: parsed.timeComplexity ?? null,
        spaceComplexity: parsed.spaceComplexity ?? null,
        confidence: parsed.confidence ?? null,
        lessonsLearned: parsed.lessonsLearned ?? null,
      },
    });

    const needsReview =
      parsed.markForReview !== undefined
        ? parsed.markForReview
        : parsed.outcome !== 'ACCEPTED' || !parsed.solvedIndependently;

    let nextStatus = problem.status;
    if (needsReview) {
      nextStatus = 'NEEDS_REVIEW';
    } else if (parsed.outcome === 'ACCEPTED') {
      nextStatus = 'SOLVED';
    } else if (parsed.outcome === 'WRONG_ANSWER' || parsed.outcome === 'COULD_NOT_SOLVE') {
      nextStatus = 'FAILED';
    } else {
      nextStatus = 'IN_PROGRESS';
    }

    await tx.problem.update({
      where: { id: parsed.problemId },
      data: {
        status: nextStatus,
        needsReview,
        confidence: parsed.confidence ?? problem.confidence,
        lastAttemptedAt: attemptedAt,
        lastSolvedAt: parsed.outcome === 'ACCEPTED' ? attemptedAt : problem.lastSolvedAt,
      },
    });

    return created;
  });

  return c.json({ data: attempt }, 201);
});

attemptsRoutes.put('/latest/:problemId', async (c) => {
  const problemId = Number.parseInt(c.req.param('problemId'), 10);
  if (Number.isNaN(problemId)) throw new AppError(400, 'INVALID_ID', 'Invalid problem ID');

  const problem = await prisma.problem.findUnique({ where: { id: problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${problemId} not found`);

  const body = (await c.req.json()) as {
    outcome?: string;
    submitCount?: number;
    readingTimeMin?: number | null;
    thinkingTimeMin?: number | null;
    codingTimeMin?: number | null;
    debugTimeMin?: number | null;
    totalTimeMin?: number | null;
    solvedIndependently?: boolean;
    attemptedAt?: string | null;
  };

  const latest = await prisma.attempt.findFirst({
    where: { problemId },
    orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
  });

  const result = await prisma.$transaction(async (tx) => {
    const r = body.readingTimeMin !== undefined ? body.readingTimeMin : (latest?.readingTimeMin ?? null);
    const t = body.thinkingTimeMin !== undefined ? body.thinkingTimeMin : (latest?.thinkingTimeMin ?? null);
    const cd = body.codingTimeMin !== undefined ? body.codingTimeMin : (latest?.codingTimeMin ?? null);
    const d = body.debugTimeMin !== undefined ? body.debugTimeMin : (latest?.debugTimeMin ?? null);

    const autoTotal =
      body.totalTimeMin !== undefined
        ? body.totalTimeMin
        : r !== null || t !== null || cd !== null || d !== null
          ? (r ?? 0) + (t ?? 0) + (cd ?? 0) + (d ?? 0)
          : (latest?.totalTimeMin ?? null);

    const attemptedAt =
      body.attemptedAt !== undefined
        ? body.attemptedAt
          ? new Date(body.attemptedAt)
          : null
        : (latest?.attemptedAt ?? null);

    const data = {
      outcome: body.outcome ?? latest?.outcome ?? 'ACCEPTED',
      solvingMode:
        body.solvedIndependently !== undefined
          ? body.solvedIndependently
            ? 'INDEPENDENT'
            : 'EDITORIAL_ASSISTED'
          : (latest?.solvingMode ?? 'INDEPENDENT'),
      solvedIndependently:
        body.solvedIndependently !== undefined
          ? body.solvedIndependently
          : (latest?.solvedIndependently ?? true),
      submitCount: body.submitCount ?? latest?.submitCount ?? 1,
      readingTimeMin: r,
      thinkingTimeMin: t,
      codingTimeMin: cd,
      debugTimeMin: d,
      totalTimeMin: autoTotal,
      attemptedAt,
    };

    const saved = latest
      ? await tx.attempt.update({ where: { id: latest.id }, data })
      : await tx.attempt.create({ data: { problemId, ...data } });

    if (body.attemptedAt !== undefined) {
      await tx.problem.update({
        where: { id: problemId },
        data: {
          lastAttemptedAt: attemptedAt,
          ...(saved.outcome === 'ACCEPTED' ? { lastSolvedAt: attemptedAt } : {}),
        },
      });
    }

    return saved;
  });

  return c.json({ data: result });
});

attemptsRoutes.delete('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid attempt ID');
  const existing = await prisma.attempt.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'ATTEMPT_NOT_FOUND', `Attempt #${id} not found`);
  await prisma.attempt.delete({ where: { id } });
  return c.json({ data: { deleted: true, id } });
});
