import { prisma } from '../../db/index.js';
import { AppError } from '../../lib/errors.js';
import type { CreateAttemptInput } from '../../schemas/index.js';

export async function createAttempt(input: CreateAttemptInput) {
  const problem = await prisma.problem.findUnique({ where: { id: input.problemId } });
  if (!problem) {
    throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${input.problemId} not found`);
  }

  const computedTotal =
    input.totalTimeMin ??
    (input.readingTimeMin !== undefined ||
    input.thinkingTimeMin !== undefined ||
    input.codingTimeMin !== undefined ||
    input.debugTimeMin !== undefined
      ? (input.readingTimeMin ?? 0) +
        (input.thinkingTimeMin ?? 0) +
        (input.codingTimeMin ?? 0) +
        (input.debugTimeMin ?? 0)
      : null);

  const attemptedAt = input.attemptedAt ? new Date(input.attemptedAt) : new Date();

  return prisma.$transaction(async (tx) => {
    const created = await tx.attempt.create({
      data: {
        problemId: input.problemId,
        attemptedAt,
        outcome: input.outcome,
        solvingMode: input.solvingMode,
        solvedIndependently: input.solvedIndependently,
        usedHints: input.usedHints,
        usedEditorial: input.usedEditorial,
        submitCount: input.submitCount,
        readingTimeMin: input.readingTimeMin ?? null,
        thinkingTimeMin: input.thinkingTimeMin ?? null,
        codingTimeMin: input.codingTimeMin ?? null,
        debugTimeMin: input.debugTimeMin ?? null,
        totalTimeMin: computedTotal,
        initialApproach: input.initialApproach ?? null,
        finalApproach: input.finalApproach ?? null,
        timeComplexity: input.timeComplexity ?? null,
        spaceComplexity: input.spaceComplexity ?? null,
        confidence: input.confidence ?? null,
        lessonsLearned: input.lessonsLearned ?? null,
      },
    });

    const needsReview =
      input.markForReview !== undefined
        ? input.markForReview
        : input.outcome !== 'ACCEPTED' || !input.solvedIndependently;

    let nextStatus = problem.status;
    if (needsReview) nextStatus = 'NEEDS_REVIEW';
    else if (input.outcome === 'ACCEPTED') nextStatus = 'SOLVED';
    else if (input.outcome === 'WRONG_ANSWER' || input.outcome === 'COULD_NOT_SOLVE') nextStatus = 'FAILED';
    else nextStatus = 'IN_PROGRESS';

    await tx.problem.update({
      where: { id: input.problemId },
      data: {
        status: nextStatus,
        needsReview,
        confidence: input.confidence ?? problem.confidence,
        lastAttemptedAt: attemptedAt,
        lastSolvedAt: input.outcome === 'ACCEPTED' ? attemptedAt : problem.lastSolvedAt,
      },
    });

    return created;
  });
}

export interface UpsertLatestAttemptInput {
  outcome?: string;
  submitCount?: number;
  readingTimeMin?: number | null;
  thinkingTimeMin?: number | null;
  codingTimeMin?: number | null;
  debugTimeMin?: number | null;
  totalTimeMin?: number | null;
  solvedIndependently?: boolean;
  attemptedAt?: string | null;
}

export async function upsertLatestAttempt(problemId: number, body: UpsertLatestAttemptInput) {
  const problem = await prisma.problem.findUnique({ where: { id: problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${problemId} not found`);

  const latest = await prisma.attempt.findFirst({
    where: { problemId },
    orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
  });

  return prisma.$transaction(async (tx) => {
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
}

export async function deleteAttempt(id: number) {
  const existing = await prisma.attempt.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'ATTEMPT_NOT_FOUND', `Attempt #${id} not found`);
  await prisma.attempt.delete({ where: { id } });
  return { deleted: true, id };
}
