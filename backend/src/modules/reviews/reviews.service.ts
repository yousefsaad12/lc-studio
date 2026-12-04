import { prisma } from '../../db/index.js';
import { REVIEW_OUTCOME_LABELS } from '../../config/messages.js';
import { addUtcDays, diffCalendarDays, endOfUtcDay, startOfUtcDay, toIsoDate } from '../../lib/dates.js';
import { AppError } from '../../lib/errors.js';
import type {
  CompleteReviewInput,
  CreateReviewInput,
  ScheduleReviewInput,
} from "./reviews.schema.js";
import {
  computeSmartSchedule,
  DEFAULT_MAX_DAILY_REVISITS,
  type SmartScheduleRecommendation,
} from './scheduler.js';

async function getDailyLoadMap(excludeProblemId?: number): Promise<Map<string, number>> {
  const scheduled = await prisma.problem.findMany({
    where: {
      nextReviewAt: { not: null },
      ...(excludeProblemId ? { id: { not: excludeProblemId } } : {}),
    },
    select: { nextReviewAt: true },
  });

  const load = new Map<string, number>();
  for (const row of scheduled) {
    if (!row.nextReviewAt) continue;
    const key = toIsoDate(row.nextReviewAt);
    load.set(key, (load.get(key) ?? 0) + 1);
  }
  return load;
}

function countCompletedSoloReviews(
  reviews: Array<{ status: string; outcome: string | null }>
): number {
  return reviews.filter(
    (r) => r.status === 'COMPLETED' && (r.outcome ?? '').toLowerCase().includes('solo')
  ).length;
}

export async function listReviewsQueue(filters: {
  status?: string;
  problemId?: number;
}) {
  const now = new Date();
  const todayEnd = endOfUtcDay(now);

  const [reviews, backlogProblems] = await Promise.all([
    prisma.review.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.problemId ? { problemId: filters.problemId } : {}),
      },
      orderBy: [
        { completedAt: "desc" },
        { scheduledFor: "asc" },
        { createdAt: "desc" },
      ],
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
          { status: "NEEDS_REVIEW" },
          { status: "FAILED" },
          { nextReviewAt: { not: null } },
        ],
      },
      orderBy: [
        { nextReviewAt: "asc" },
        { lastAttemptedAt: "desc" },
        { id: "desc" },
      ],
      include: {
        topics: { include: { topic: true } },
        attempts: {
          orderBy: [{ attemptedAt: "desc" }, { createdAt: "desc" }],
          take: 1,
        },
        comments: { orderBy: { createdAt: "desc" }, take: 1 },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    }),
  ]);

  const dailyLoad = new Map<string, number>();
  for (const p of backlogProblems) {
    const scheduledDate =
      p.nextReviewAt ?? p.reviews.find((r) => r.status === 'PENDING')?.scheduledFor ?? null;
    if (scheduledDate) {
      const key = toIsoDate(scheduledDate);
      dailyLoad.set(key, (dailyLoad.get(key) ?? 0) + 1);
    }
  }

  const formattedBacklog = backlogProblems.map((p) => {
    const pendingReview = p.reviews.find((r) => r.status === 'PENDING') ?? null;
    const scheduledDate = p.nextReviewAt ?? pendingReview?.scheduledFor ?? null;
    const daysFromToday = scheduledDate
      ? diffCalendarDays(scheduledDate, now)
      : null;
    const latestAttempt = p.attempts[0] ?? null;

    const recommended = computeSmartSchedule(
      {
        difficulty: p.difficulty,
        latestOutcome: latestAttempt?.outcome ?? null,
        solvedIndependently: latestAttempt ? latestAttempt.solvedIndependently : null,
        readingTimeMin: latestAttempt?.readingTimeMin ?? null,
        thinkingTimeMin: latestAttempt?.thinkingTimeMin ?? null,
        codingTimeMin: latestAttempt?.codingTimeMin ?? null,
        debugTimeMin: latestAttempt?.debugTimeMin ?? null,
        totalTimeMin: latestAttempt?.totalTimeMin ?? null,
        submitCount: latestAttempt?.submitCount ?? null,
        completedSoloCount: countCompletedSoloReviews(p.reviews),
      },
      dailyLoad,
      { now, maxPerDay: DEFAULT_MAX_DAILY_REVISITS }
    );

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
      lastAttemptedAt: p.lastAttemptedAt
        ? p.lastAttemptedAt.toISOString()
        : null,
      lastSolvedAt: p.lastSolvedAt ? p.lastSolvedAt.toISOString() : null,
      daysFromToday,
      recommended,
      topics: p.topics.map((t) => t.topic),
      latestAttempt,
      latestComment: p.comments[0] ?? null,
      pendingReview,
    };
  });

  const dueNow = formattedBacklog
    .filter(
      (p) =>
        p.nextReviewAt !== null &&
        new Date(p.nextReviewAt).getTime() <= todayEnd.getTime(),
    )
    .sort((a, b) => (a.nextReviewAt ?? "").localeCompare(b.nextReviewAt ?? ""));

  const upcoming = formattedBacklog
    .filter(
      (p) =>
        p.nextReviewAt !== null &&
        new Date(p.nextReviewAt).getTime() > todayEnd.getTime(),
    )
    .sort((a, b) => (a.nextReviewAt ?? "").localeCompare(b.nextReviewAt ?? ""));

  const unscheduled = formattedBacklog
    .filter((p) => p.nextReviewAt === null)
    .sort((a, b) =>
      (b.lastAttemptedAt ?? "").localeCompare(a.lastAttemptedAt ?? ""),
    );

  const completed = reviews
    .filter((r) => r.status === "COMPLETED")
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
  const problem = await prisma.problem.findUnique({
    where: { id: input.problemId },
    include: {
      attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 1 },
      reviews: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${input.problemId} not found`);

  let targetDate: Date;
  let recommendation: SmartScheduleRecommendation | null = null;

  const useSmart =
    input.mode === 'smart' || (input.days === undefined && !input.scheduledFor);

  if (useSmart) {
    const dailyLoad = await getDailyLoadMap(input.problemId);
    const latest = problem.attempts[0] ?? null;
    recommendation = computeSmartSchedule(
      {
        difficulty: problem.difficulty,
        latestOutcome: latest?.outcome ?? null,
        solvedIndependently: latest ? latest.solvedIndependently : null,
        readingTimeMin: latest?.readingTimeMin ?? null,
        thinkingTimeMin: latest?.thinkingTimeMin ?? null,
        codingTimeMin: latest?.codingTimeMin ?? null,
        debugTimeMin: latest?.debugTimeMin ?? null,
        totalTimeMin: latest?.totalTimeMin ?? null,
        submitCount: latest?.submitCount ?? null,
        completedSoloCount: countCompletedSoloReviews(problem.reviews),
      },
      dailyLoad
    );
    targetDate = new Date(`${recommendation.date}T00:00:00.000Z`);
  } else if (input.scheduledFor) {
    const raw =
      input.scheduledFor.length === 10
        ? `${input.scheduledFor}T00:00:00.000Z`
        : input.scheduledFor;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      throw new AppError(400, "INVALID_DATE", "Invalid scheduledFor date");
    }
    targetDate = startOfUtcDay(d);
  } else {
    targetDate = addUtcDays(new Date(), input.days ?? 7);
  }

  const review = await prisma.$transaction(async (tx) => {
    const existingPending = await tx.review.findFirst({
      where: { problemId: input.problemId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
    });

    const saved = existingPending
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
            status: "PENDING",
            confidenceBefore: problem.confidence,
            notes: input.notes ?? null,
          },
        });

    await tx.problem.update({
      where: { id: input.problemId },
      data: {
        needsReview: true,
        status: problem.status === "FAILED" ? "FAILED" : "NEEDS_REVIEW",
        nextReviewAt: targetDate,
      },
    });

    return saved;
  });

  return { ...review, recommendation };
}

export async function scheduleAllUnscheduled(maxPerDay = DEFAULT_MAX_DAILY_REVISITS) {
  const now = new Date();
  const [dailyLoad, unscheduled] = await Promise.all([
    getDailyLoadMap(),
    prisma.problem.findMany({
      where: {
        nextReviewAt: null,
        OR: [{ needsReview: true }, { status: 'NEEDS_REVIEW' }, { status: 'FAILED' }],
      },
      orderBy: [{ lastAttemptedAt: 'desc' }, { id: 'desc' }],
      include: {
        attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 1 },
        reviews: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    }),
  ]);

  if (unscheduled.length === 0) {
    return {
      scheduledCount: 0,
      items: [] as Array<{ problemId: number; date: string; days: number; reason: string }>,
    };
  }

  const urgency = (p: (typeof unscheduled)[number]) => {
    const att = p.attempts[0];
    if (att && att.outcome !== 'ACCEPTED') return 0;
    if (att && !att.solvedIndependently) return 1;
    return 2;
  };
  const ordered = [...unscheduled].sort((a, b) => urgency(a) - urgency(b));

  const assignments: Array<{
    problem: (typeof unscheduled)[number];
    rec: SmartScheduleRecommendation;
  }> = [];

  for (const p of ordered) {
    const latest = p.attempts[0] ?? null;
    const rec = computeSmartSchedule(
      {
        difficulty: p.difficulty,
        latestOutcome: latest?.outcome ?? null,
        solvedIndependently: latest ? latest.solvedIndependently : null,
        readingTimeMin: latest?.readingTimeMin ?? null,
        thinkingTimeMin: latest?.thinkingTimeMin ?? null,
        codingTimeMin: latest?.codingTimeMin ?? null,
        debugTimeMin: latest?.debugTimeMin ?? null,
        totalTimeMin: latest?.totalTimeMin ?? null,
        submitCount: latest?.submitCount ?? null,
        completedSoloCount: countCompletedSoloReviews(p.reviews),
      },
      dailyLoad,
      { now, maxPerDay }
    );
    dailyLoad.set(rec.date, (dailyLoad.get(rec.date) ?? 0) + 1);
    assignments.push({ problem: p, rec });
  }

  await prisma.$transaction(async (tx) => {
    for (const { problem, rec } of assignments) {
      const targetDate = new Date(`${rec.date}T00:00:00.000Z`);
      const existingPending = await tx.review.findFirst({
        where: { problemId: problem.id, status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
      });

      if (existingPending) {
        await tx.review.update({
          where: { id: existingPending.id },
          data: { scheduledFor: targetDate },
        });
      } else {
        await tx.review.create({
          data: {
            problemId: problem.id,
            scheduledFor: targetDate,
            status: 'PENDING',
            confidenceBefore: problem.confidence,
          },
        });
      }

      await tx.problem.update({
        where: { id: problem.id },
        data: {
          needsReview: true,
          status: problem.status === 'FAILED' ? 'FAILED' : 'NEEDS_REVIEW',
          nextReviewAt: targetDate,
        },
      });
    }
  });

  return {
    scheduledCount: assignments.length,
    items: assignments.map(({ problem, rec }) => ({
      problemId: problem.id,
      date: rec.date,
      days: rec.days,
      reason: rec.reason,
    })),
  };
}

export async function completeReview(input: CompleteReviewInput) {
  const problem = await prisma.problem.findUnique({
    where: { id: input.problemId },
    include: {
      attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 1 },
      reviews: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  });
  if (!problem) throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${input.problemId} not found`);

  const now = new Date();
  const noteText = input.notes?.trim() || null;
  const outcomeLabel = REVIEW_OUTCOME_LABELS[input.result];

  const shouldReschedule =
    input.result === 'STILL_STRUGGLED' ||
    (input.result === 'SOLVED_ASSISTED' && input.rescheduleDays !== 0);

  let nextDate: Date | null = null;
  if (shouldReschedule) {
    if (input.rescheduleDays !== undefined) {
      nextDate = addUtcDays(now, input.rescheduleDays);
    } else {
      const dailyLoad = await getDailyLoadMap(input.problemId);
      const latest = problem.attempts[0] ?? null;
      const rec = computeSmartSchedule(
        {
          difficulty: problem.difficulty,
          latestOutcome: input.result === 'STILL_STRUGGLED' ? 'WRONG_ANSWER' : 'ACCEPTED',
          solvedIndependently: false,
          readingTimeMin: latest?.readingTimeMin ?? null,
          thinkingTimeMin: latest?.thinkingTimeMin ?? null,
          codingTimeMin: latest?.codingTimeMin ?? null,
          debugTimeMin: latest?.debugTimeMin ?? null,
          totalTimeMin: latest?.totalTimeMin ?? null,
          submitCount: 1,
          completedSoloCount: countCompletedSoloReviews(problem.reviews),
        },
        dailyLoad,
        { now }
      );
      nextDate = new Date(`${rec.date}T00:00:00.000Z`);
    }
  }

  return prisma.$transaction(async (tx) => {
    const existingPending = await tx.review.findFirst({
      where: { problemId: input.problemId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
    });

    const completedReview = existingPending
      ? await tx.review.update({
          where: { id: existingPending.id },
          data: {
            status: "COMPLETED",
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
            status: "COMPLETED",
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
        outcome:
          input.result === "STILL_STRUGGLED" ? "WRONG_ANSWER" : "ACCEPTED",
        solvingMode: "REATTEMPT",
        solvedIndependently: input.result === "SOLVED_SOLO",
        usedHints: input.result === "SOLVED_ASSISTED",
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
          category: "REVIEW",
          content: noteText,
          source: "USER",
        },
      });
    }

    if (nextDate) {
      await tx.review.create({
        data: {
          problemId: input.problemId,
          scheduledFor: nextDate,
          status: "PENDING",
          confidenceBefore: input.confidenceAfter ?? problem.confidence,
          notes: noteText,
        },
      });
    }

    const updatedProblem = await tx.problem.update({
      where: { id: input.problemId },
      data: {
        needsReview: shouldReschedule,
        status: shouldReschedule ? "NEEDS_REVIEW" : "SOLVED",
        nextReviewAt: nextDate,
        confidence: input.confidenceAfter ?? problem.confidence,
        lastAttemptedAt: now,
        lastSolvedAt:
          input.result === "STILL_STRUGGLED" ? problem.lastSolvedAt : now,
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
    include: { attempts: { where: { outcome: "ACCEPTED" }, take: 1 } },
  });
  if (!problem)
    throw new AppError(
      404,
      "PROBLEM_NOT_FOUND",
      `Problem #${problemId} not found`,
    );

  await prisma.$transaction(async (tx) => {
    await tx.review.updateMany({
      where: { problemId, status: "PENDING" },
      data: { status: "SKIPPED" },
    });

    const nextStatus =
      problem.status === "NEEDS_REVIEW"
        ? problem.attempts.length > 0
          ? "SOLVED"
          : "IN_PROGRESS"
        : problem.status;

    await tx.problem.update({
      where: { id: problemId },
      data: { needsReview: false, nextReviewAt: null, status: nextStatus },
    });
  });

  return { dismissed: true, problemId };
}

export async function createReview(input: CreateReviewInput) {
  const problem = await prisma.problem.findUnique({
    where: { id: input.problemId },
  });
  if (!problem)
    throw new AppError(
      404,
      "PROBLEM_NOT_FOUND",
      `Problem #${input.problemId} not found`,
    );

  return prisma.$transaction(async (tx) => {
    const created = await tx.review.create({
      data: {
        problemId: input.problemId,
        scheduledFor: input.scheduledFor
          ? new Date(input.scheduledFor)
          : new Date(),
        completedAt: input.status === "COMPLETED" ? new Date() : null,
        status: input.status,
        outcome: input.outcome ?? null,
        confidenceBefore: input.confidenceBefore ?? problem.confidence,
        confidenceAfter: input.confidenceAfter ?? null,
        notes: input.notes ?? null,
      },
    });

    if (input.status === "COMPLETED") {
      await tx.problem.update({
        where: { id: input.problemId },
        data: {
          needsReview: false,
          status: "SOLVED",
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
