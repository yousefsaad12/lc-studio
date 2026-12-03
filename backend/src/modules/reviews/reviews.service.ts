import { prisma } from '../../db/index.js';
import { REVIEW_OUTCOME_LABELS } from '../../config/messages.js';
import { addUtcDays, diffCalendarDays, endOfUtcDay, startOfUtcDay } from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import type {
  CompleteReviewInput,
  CreateReviewInput,
  ScheduleReviewInput,
} from '../../schemas/index.js';

export async function listReviewsQueue(filters: { status?: string; problemId?: number }) {
  const now = new Date();
  const todayEnd = endOfUtcDay(now);

  const [reviews, backlogProblems] = await Promise.all([
    prisma.review.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.problemId ? { problemId: filters.problemId } : {}),
      },
      orderBy: [{ completedAt: 'desc' }, { scheduledFor: 'asc' }, { createdAt: 'desc' }],
      include: {
        problem: {
          select: {
            id: true,
            leetcodeNumber: true,
            title: true,
            difficulty: true,
            status: true,
            needsReview: true,
            nextReviewAt: true,
            lastSolvedAt: true,
            topics: { include: { topic: true } },
          },
        },
      },
    }),
    prisma.problem.findMany({
      where: {
        OR: [
          { needsReview: true },
          { status: 'NEEDS_REVIEW' },
          { status: 'FAILED' },
          { nextReviewAt: { not: null } },
        ],
      },
      orderBy: [{ nextReviewAt: 'asc' }, { lastAttemptedAt: 'desc' }, { id: 'desc' }],
      include: {
        topics: { include: { topic: true } },
        attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 1 },
        comments: { orderBy: { createdAt: 'desc' }, take: 1 },
        reviews: {
          where: { status: 'PENDING' },
          orderBy: { scheduledFor: 'asc' },
          take: 1,
        },
      },
    }),
  ]);

  const formattedBacklog = backlogProblems.map((p) => {
    const scheduledDate = p.nextReviewAt ?? p.reviews[0]?.scheduledFor ?? null;
    const daysFromToday = scheduledDate ? diffCalendarDays(scheduledDate, now) : null;
    return {
      id: p.id,
      slug: p.slug,
      leetcodeNumber: p.leetcodeNumber,
      title: p.title,
      leetcodeUrl: p.leetcodeUrl,
      difficulty: p.difficulty,
      status: p.status,
      needsReview: p.needsReview,
      confidence: p.confidence,
      nextReviewAt: scheduledDate ? scheduledDate.toISOString() : null,
      lastAttemptedAt: p.lastAttemptedAt ? p.lastAttemptedAt.toISOString() : null,
      lastSolvedAt: p.lastSolvedAt ? p.lastSolvedAt.toISOString() : null,
      daysFromToday,
      topics: p.topics.map((t) => t.topic),
      latestAttempt: p.attempts[0] ?? null,
      latestComment: p.comments[0] ?? null,
      pendingReview: p.reviews[0] ?? null,
    };
  });

  const dueNow = formattedBacklog
    .filter((p) => p.nextReviewAt !== null && new Date(p.nextReviewAt).getTime() <= todayEnd.getTime())
    .sort((a, b) => (a.nextReviewAt ?? '').localeCompare(b.nextReviewAt ?? ''));

  const upcoming = formattedBacklog
    .filter((p) => p.nextReviewAt !== null && new Date(p.nextReviewAt).getTime() > todayEnd.getTime())
    .sort((a, b) => (a.nextReviewAt ?? '').localeCompare(b.nextReviewAt ?? ''));

  const unscheduled = formattedBacklog
    .filter((p) => p.nextReviewAt === null)
    .sort((a, b) => (b.lastAttemptedAt ?? '').localeCompare(a.lastAttemptedAt ?? ''));

  const completed = reviews
    .filter((r) => r.status === 'COMPLETED')
    .slice(0, 40)
    .map((r) => ({
      ...r,
      problem: {
        ...r.problem,
        topics: r.problem.topics.map((t) => t.topic),
      },
    }));

  return {
    reviews,
    backlog: formattedBacklog,
    dueNow,
    upcoming,
    unscheduled,
    completed,
    counts: {
      dueNow: dueNow.length,
      upcoming: upcoming.length,
      unscheduled: unscheduled.length,
      completed: completed.length,
      totalActive: dueNow.length + upcoming.length + unscheduled.length,
    },
  };
}

export async function scheduleReview(input: ScheduleReviewInput) {
  const problem = await prisma.problem.findUnique({ where: { id: input.problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${input.problemId} not found`);

  let targetDate: Date;
  if (input.scheduledFor) {
    const raw =
      input.scheduledFor.length === 10 ? `${input.scheduledFor}T00:00:00.000Z` : input.scheduledFor;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      throw new AppError(400, 'INVALID_DATE', 'Invalid scheduledFor date');
    }
    targetDate = startOfUtcDay(d);
  } else {
    targetDate = addUtcDays(new Date(), input.days ?? 7);
  }

  return prisma.$transaction(async (tx) => {
    const existingPending = await tx.review.findFirst({
      where: { problemId: input.problemId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });

    const review = existingPending
      ? await tx.review.update({
          where: { id: existingPending.id },
          data: {
            scheduledFor: targetDate,
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
          },
        })
      : await tx.review.create({
          data: {
            problemId: input.problemId,
            scheduledFor: targetDate,
            status: 'PENDING',
            confidenceBefore: problem.confidence,
            notes: input.notes ?? null,
          },
        });

    await tx.problem.update({
      where: { id: input.problemId },
      data: {
        needsReview: true,
        status: problem.status === 'FAILED' ? 'FAILED' : 'NEEDS_REVIEW',
        nextReviewAt: targetDate,
      },
    });

    return review;
  });
}

export async function completeReview(input: CompleteReviewInput) {
  const problem = await prisma.problem.findUnique({ where: { id: input.problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${input.problemId} not found`);

  const now = new Date();
  const noteText = input.notes?.trim() || null;
  const outcomeLabel = REVIEW_OUTCOME_LABELS[input.result];

  const shouldReschedule =
    input.result === 'STILL_STRUGGLED' ||
    (input.result === 'SOLVED_ASSISTED' && (input.rescheduleDays ?? 7) > 0);
  const nextDate = shouldReschedule ? addUtcDays(now, input.rescheduleDays ?? 7) : null;

  return prisma.$transaction(async (tx) => {
    const existingPending = await tx.review.findFirst({
      where: { problemId: input.problemId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });

    const completedReview = existingPending
      ? await tx.review.update({
          where: { id: existingPending.id },
          data: {
            status: 'COMPLETED',
            completedAt: now,
            outcome: outcomeLabel,
            confidenceAfter: input.confidenceAfter ?? problem.confidence,
            notes: noteText ?? existingPending.notes,
          },
        })
      : await tx.review.create({
          data: {
            problemId: input.problemId,
            scheduledFor: problem.nextReviewAt ?? now,
            completedAt: now,
            status: 'COMPLETED',
            outcome: outcomeLabel,
            confidenceBefore: problem.confidence,
            confidenceAfter: input.confidenceAfter ?? problem.confidence,
            notes: noteText,
          },
        });

    await tx.attempt.create({
      data: {
        problemId: input.problemId,
        attemptedAt: now,
        outcome: input.result === 'STILL_STRUGGLED' ? 'WRONG_ANSWER' : 'ACCEPTED',
        solvingMode: 'REATTEMPT',
        solvedIndependently: input.result === 'SOLVED_SOLO',
        usedHints: input.result === 'SOLVED_ASSISTED',
        usedEditorial: false,
        submitCount: 1,
        confidence: input.confidenceAfter ?? null,
        lessonsLearned: noteText,
      },
    });

    if (noteText) {
      await tx.comment.create({
        data: {
          problemId: input.problemId,
          category: 'REVIEW',
          content: noteText,
          source: 'USER',
        },
      });
    }

    if (nextDate) {
      await tx.review.create({
        data: {
          problemId: input.problemId,
          scheduledFor: nextDate,
          status: 'PENDING',
          confidenceBefore: input.confidenceAfter ?? problem.confidence,
          notes: noteText,
        },
      });
    }

    const updatedProblem = await tx.problem.update({
      where: { id: input.problemId },
      data: {
        needsReview: shouldReschedule,
        status: shouldReschedule ? 'NEEDS_REVIEW' : 'SOLVED',
        nextReviewAt: nextDate,
        confidence: input.confidenceAfter ?? problem.confidence,
        lastAttemptedAt: now,
        lastSolvedAt: input.result === 'STILL_STRUGGLED' ? problem.lastSolvedAt : now,
      },
    });

    return {
      review: completedReview,
      problem: updatedProblem,
      rescheduledFor: nextDate?.toISOString() ?? null,
    };
  });
}

export async function dismissReview(problemId: number) {
  const problem = await prisma.problem.findUnique({
    where: { id: problemId },
    include: { attempts: { where: { outcome: 'ACCEPTED' }, take: 1 } },
  });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${problemId} not found`);

  await prisma.$transaction(async (tx) => {
    await tx.review.updateMany({
      where: { problemId, status: 'PENDING' },
      data: { status: 'SKIPPED' },
    });

    const nextStatus =
      problem.status === 'NEEDS_REVIEW'
        ? problem.attempts.length > 0
          ? 'SOLVED'
          : 'IN_PROGRESS'
        : problem.status;

    await tx.problem.update({
      where: { id: problemId },
      data: { needsReview: false, nextReviewAt: null, status: nextStatus },
    });
  });

  return { dismissed: true, problemId };
}

export async function createReview(input: CreateReviewInput) {
  const problem = await prisma.problem.findUnique({ where: { id: input.problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${input.problemId} not found`);

  return prisma.$transaction(async (tx) => {
    const created = await tx.review.create({
      data: {
        problemId: input.problemId,
        scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : new Date(),
        completedAt: input.status === 'COMPLETED' ? new Date() : null,
        status: input.status,
        outcome: input.outcome ?? null,
        confidenceBefore: input.confidenceBefore ?? problem.confidence,
        confidenceAfter: input.confidenceAfter ?? null,
        notes: input.notes ?? null,
      },
    });

    if (input.status === 'COMPLETED') {
      await tx.problem.update({
        where: { id: input.problemId },
        data: {
          needsReview: false,
          status: 'SOLVED',
          confidence: input.confidenceAfter ?? problem.confidence,
          nextReviewAt: null,
        },
      });
    } else if (input.scheduledFor) {
      await tx.problem.update({
        where: { id: input.problemId },
        data: {
          needsReview: true,
          nextReviewAt: new Date(input.scheduledFor),
        },
      });
    }

    return created;
  });
}
