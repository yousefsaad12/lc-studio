import { Hono } from 'hono';
import { prisma } from '../../db/index.js';
import {
  completeReviewSchema,
  createReviewSchema,
  scheduleReviewSchema,
  updateReviewSchema,
} from '../../shared/index.js';
import { AppError } from '../../lib/errors.js';

export const reviewsRoutes = new Hono();

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

function endOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

function addDays(base: Date, days: number): Date {
  const d = startOfUtcDay(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function diffCalendarDays(target: Date, base: Date): number {
  const ms = startOfUtcDay(target).getTime() - startOfUtcDay(base).getTime();
  return Math.round(ms / 86_400_000);
}

reviewsRoutes.get('/', async (c) => {
  const status = c.req.query('status');
  const problemId = c.req.query('problemId');

  const now = new Date();
  const todayEnd = endOfUtcDay(now);

  const [reviews, backlogProblems] = await Promise.all([
    prisma.review.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(problemId ? { problemId: Number.parseInt(problemId, 10) } : {}),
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

  return c.json({
    data: {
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
    },
  });
});

// Schedule (or reschedule) a problem revisit — defaults to +7 days
reviewsRoutes.post('/schedule', async (c) => {
  const body = await c.req.json();
  const parsed = scheduleReviewSchema.parse(body);

  const problem = await prisma.problem.findUnique({ where: { id: parsed.problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${parsed.problemId} not found`);

  let targetDate: Date;
  if (parsed.scheduledFor) {
    const raw = parsed.scheduledFor.length === 10
      ? `${parsed.scheduledFor}T00:00:00.000Z`
      : parsed.scheduledFor;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      throw new AppError(400, 'INVALID_DATE', 'Invalid scheduledFor date');
    }
    targetDate = startOfUtcDay(d);
  } else {
    targetDate = addDays(new Date(), parsed.days ?? 7);
  }

  const result = await prisma.$transaction(async (tx) => {
    const existingPending = await tx.review.findFirst({
      where: { problemId: parsed.problemId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });

    const review = existingPending
      ? await tx.review.update({
          where: { id: existingPending.id },
          data: {
            scheduledFor: targetDate,
            ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          },
        })
      : await tx.review.create({
          data: {
            problemId: parsed.problemId,
            scheduledFor: targetDate,
            status: 'PENDING',
            confidenceBefore: problem.confidence,
            notes: parsed.notes ?? null,
          },
        });

    await tx.problem.update({
      where: { id: parsed.problemId },
      data: {
        needsReview: true,
        status: problem.status === 'FAILED' ? 'FAILED' : 'NEEDS_REVIEW',
        nextReviewAt: targetDate,
      },
    });

    return review;
  });

  return c.json({ data: result }, 201);
});

// Complete a revisit from the To-Do List (Solved Solo, Solved w/ Help, or Still Struggled)
reviewsRoutes.post('/complete', async (c) => {
  const body = await c.req.json();
  const parsed = completeReviewSchema.parse(body);

  const problem = await prisma.problem.findUnique({ where: { id: parsed.problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${parsed.problemId} not found`);

  const now = new Date();
  const noteText = parsed.notes?.trim() || null;

  const outcomeLabel =
    parsed.result === 'SOLVED_SOLO'
      ? 'Solved solo on revisit'
      : parsed.result === 'SOLVED_ASSISTED'
        ? 'Solved with help on revisit'
        : 'Still struggled — rescheduled';

  const shouldReschedule =
    parsed.result === 'STILL_STRUGGLED' ||
    (parsed.result === 'SOLVED_ASSISTED' && (parsed.rescheduleDays ?? 7) > 0);
  const nextDate = shouldReschedule ? addDays(now, parsed.rescheduleDays ?? 7) : null;

  const result = await prisma.$transaction(async (tx) => {
    const existingPending = await tx.review.findFirst({
      where: { problemId: parsed.problemId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });

    const completedReview = existingPending
      ? await tx.review.update({
          where: { id: existingPending.id },
          data: {
            status: 'COMPLETED',
            completedAt: now,
            outcome: outcomeLabel,
            confidenceAfter: parsed.confidenceAfter ?? problem.confidence,
            notes: noteText ?? existingPending.notes,
          },
        })
      : await tx.review.create({
          data: {
            problemId: parsed.problemId,
            scheduledFor: problem.nextReviewAt ?? now,
            completedAt: now,
            status: 'COMPLETED',
            outcome: outcomeLabel,
            confidenceBefore: problem.confidence,
            confidenceAfter: parsed.confidenceAfter ?? problem.confidence,
            notes: noteText,
          },
        });

    // Record a real REATTEMPT so weekly analytics & progress stay accurate
    await tx.attempt.create({
      data: {
        problemId: parsed.problemId,
        attemptedAt: now,
        outcome: parsed.result === 'STILL_STRUGGLED' ? 'WRONG_ANSWER' : 'ACCEPTED',
        solvingMode: 'REATTEMPT',
        solvedIndependently: parsed.result === 'SOLVED_SOLO',
        usedHints: parsed.result === 'SOLVED_ASSISTED',
        usedEditorial: false,
        submitCount: 1,
        confidence: parsed.confidenceAfter ?? null,
        lessonsLearned: noteText,
      },
    });

    if (noteText) {
      await tx.comment.create({
        data: {
          problemId: parsed.problemId,
          category: 'REVIEW',
          content: noteText,
          source: 'USER',
        },
      });
    }

    if (nextDate) {
      await tx.review.create({
        data: {
          problemId: parsed.problemId,
          scheduledFor: nextDate,
          status: 'PENDING',
          confidenceBefore: parsed.confidenceAfter ?? problem.confidence,
          notes: noteText,
        },
      });
    }

    const updatedProblem = await tx.problem.update({
      where: { id: parsed.problemId },
      data: {
        needsReview: shouldReschedule,
        status: shouldReschedule ? 'NEEDS_REVIEW' : 'SOLVED',
        nextReviewAt: nextDate,
        confidence: parsed.confidenceAfter ?? problem.confidence,
        lastAttemptedAt: now,
        lastSolvedAt: parsed.result === 'STILL_STRUGGLED' ? problem.lastSolvedAt : now,
      },
    });

    return { review: completedReview, problem: updatedProblem, rescheduledFor: nextDate?.toISOString() ?? null };
  });

  return c.json({ data: result });
});

// Remove a problem from the revisit queue without logging a full attempt
reviewsRoutes.post('/dismiss', async (c) => {
  const body = (await c.req.json()) as { problemId?: number };
  const problemId = Number(body.problemId);
  if (!problemId || Number.isNaN(problemId)) {
    throw new AppError(400, 'INVALID_ID', 'Valid problemId is required');
  }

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
      data: {
        needsReview: false,
        nextReviewAt: null,
        status: nextStatus,
      },
    });
  });

  return c.json({ data: { dismissed: true, problemId } });
});

reviewsRoutes.post('/', async (c) => {
  const body = await c.req.json();
  const parsed = createReviewSchema.parse(body);

  const problem = await prisma.problem.findUnique({ where: { id: parsed.problemId } });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${parsed.problemId} not found`);

  const review = await prisma.$transaction(async (tx) => {
    const created = await tx.review.create({
      data: {
        problemId: parsed.problemId,
        scheduledFor: parsed.scheduledFor ? new Date(parsed.scheduledFor) : new Date(),
        completedAt: parsed.status === 'COMPLETED' ? new Date() : null,
        status: parsed.status,
        outcome: parsed.outcome ?? null,
        confidenceBefore: parsed.confidenceBefore ?? problem.confidence,
        confidenceAfter: parsed.confidenceAfter ?? null,
        notes: parsed.notes ?? null,
      },
    });

    if (parsed.status === 'COMPLETED') {
      await tx.problem.update({
        where: { id: parsed.problemId },
        data: {
          needsReview: false,
          status: 'SOLVED',
          confidence: parsed.confidenceAfter ?? problem.confidence,
          nextReviewAt: null,
        },
      });
    } else if (parsed.scheduledFor) {
      await tx.problem.update({
        where: { id: parsed.problemId },
        data: {
          needsReview: true,
          nextReviewAt: new Date(parsed.scheduledFor),
        },
      });
    }

    return created;
  });

  return c.json({ data: review }, 201);
});

reviewsRoutes.patch('/:id', async (c) => {
  const id = Number.parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) throw new AppError(400, 'INVALID_ID', 'Invalid review ID');

  const existing = await prisma.review.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'REVIEW_NOT_FOUND', `Review #${id} not found`);

  const body = await c.req.json();
  const parsed = updateReviewSchema.parse(body);

  const updated = await prisma.$transaction(async (tx) => {
    const rev = await tx.review.update({
      where: { id },
      data: {
        ...(parsed.scheduledFor !== undefined
          ? { scheduledFor: parsed.scheduledFor ? new Date(parsed.scheduledFor) : null }
          : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.status === 'COMPLETED' ? { completedAt: new Date() } : {}),
        ...(parsed.outcome !== undefined ? { outcome: parsed.outcome } : {}),
        ...(parsed.confidenceAfter !== undefined ? { confidenceAfter: parsed.confidenceAfter } : {}),
        ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
      },
    });

    if (parsed.status === 'COMPLETED') {
      await tx.problem.update({
        where: { id: existing.problemId },
        data: {
          needsReview: false,
          status: 'SOLVED',
          confidence: parsed.confidenceAfter ?? undefined,
          nextReviewAt: null,
        },
      });
    }

    return rev;
  });

  return c.json({ data: updated });
});
