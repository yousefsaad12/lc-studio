import { prisma } from '../../db/index.js';
import { avg, round1 } from '../../lib/dates.js';
import { DIFFICULTIES } from '../../schemas/enums.js';
import { extractMistakeSignals } from './notes-parser.js';

export async function getAnalyticsOverview() {
  const [problems, attempts, comments, reviews] = await Promise.all([
    prisma.problem.findMany({
      include: {
        topics: { include: { topic: true } },
        attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }] },
      },
    }),
    prisma.attempt.findMany({ orderBy: [{ attemptedAt: 'asc' }, { createdAt: 'asc' }] }),
    prisma.comment.findMany({
      orderBy: { createdAt: 'desc' },
      include: { problem: { select: { id: true, title: true, leetcodeNumber: true } } },
    }),
    prisma.review.findMany({ orderBy: { createdAt: 'desc' } }),
  ]);

  const totalProblems = problems.length;
  const solvedCount = problems.filter((p) => p.status === 'SOLVED').length;
  const needsReviewCount = problems.filter((p) => p.status === 'NEEDS_REVIEW' || p.needsReview).length;
  const inProgressCount = problems.filter((p) => p.status === 'IN_PROGRESS').length;
  const failedCount = problems.filter((p) => p.status === 'FAILED').length;
  const notStartedCount = problems.filter((p) => p.status === 'NOT_STARTED').length;

  const acceptedProblems = problems.filter((p) => p.attempts.some((a) => a.outcome === 'ACCEPTED')).length;
  const completionPct = totalProblems > 0 ? round1((acceptedProblems / totalProblems) * 100) : 0;

  const byDifficulty = DIFFICULTIES.map((diff) => {
    const group = problems.filter((p) => p.difficulty === diff);
    const groupAccepted = group.filter((p) => p.attempts.some((a) => a.outcome === 'ACCEPTED')).length;
    const groupSolved = group.filter((p) => p.status === 'SOLVED').length;
    const groupNeedsReview = group.filter((p) => p.needsReview || p.status === 'NEEDS_REVIEW').length;
    const groupAttempts = group.flatMap((p) => p.attempts);
    const independentCount = groupAttempts.filter((a) => a.solvedIndependently).length;
    const avgTime = avg(
      groupAttempts.map((a) => a.totalTimeMin).filter((v): v is number => v !== null && v > 0)
    );

    return {
      difficulty: diff,
      total: group.length,
      solved: groupSolved,
      accepted: groupAccepted,
      needsReview: groupNeedsReview,
      completionPct: group.length > 0 ? round1((groupAccepted / group.length) * 100) : 0,
      independentRate:
        groupAttempts.length > 0 ? round1((independentCount / groupAttempts.length) * 100) : null,
      avgTotalTimeMin: avgTime,
    };
  });

  const topicMap = new Map<
    string,
    {
      name: string;
      slug: string;
      total: number;
      accepted: number;
      needsReview: number;
      failedAttempts: number;
      totalAttempts: number;
      independentAttempts: number;
      totalTimes: number[];
    }
  >();

  for (const p of problems) {
    const hasAccepted = p.attempts.some((a) => a.outcome === 'ACCEPTED');
    const failedCountForP = p.attempts.filter(
      (a) => a.outcome === 'WRONG_ANSWER' || a.outcome === 'COULD_NOT_SOLVE'
    ).length;

    for (const pt of p.topics) {
      const t = pt.topic;
      let entry = topicMap.get(t.slug);
      if (!entry) {
        entry = {
          name: t.name,
          slug: t.slug,
          total: 0,
          accepted: 0,
          needsReview: 0,
          failedAttempts: 0,
          totalAttempts: 0,
          independentAttempts: 0,
          totalTimes: [],
        };
        topicMap.set(t.slug, entry);
      }
      entry.total++;
      if (hasAccepted) entry.accepted++;
      if (p.needsReview || p.status === 'NEEDS_REVIEW') entry.needsReview++;
      entry.failedAttempts += failedCountForP;
      entry.totalAttempts += p.attempts.length;
      entry.independentAttempts += p.attempts.filter((a) => a.solvedIndependently).length;
      for (const a of p.attempts) {
        if (a.totalTimeMin !== null && a.totalTimeMin > 0) entry.totalTimes.push(a.totalTimeMin);
      }
    }
  }

  const byTopic = Array.from(topicMap.values())
    .map((t) => {
      const independentRate =
        t.totalAttempts > 0 ? round1((t.independentAttempts / t.totalAttempts) * 100) : null;
      const failureRate =
        t.totalAttempts > 0 ? round1((t.failedAttempts / t.totalAttempts) * 100) : null;
      const revisitRate = t.total > 0 ? round1((t.needsReview / t.total) * 100) : 0;
      const needsAttention =
        t.totalAttempts >= 2 &&
        ((failureRate !== null && failureRate >= 25) ||
          revisitRate >= 35 ||
          (independentRate !== null && independentRate < 65));

      return {
        name: t.name,
        slug: t.slug,
        total: t.total,
        accepted: t.accepted,
        unresolved: t.total - t.accepted,
        needsReview: t.needsReview,
        failedAttempts: t.failedAttempts,
        totalAttempts: t.totalAttempts,
        completionPct: t.total > 0 ? round1((t.accepted / t.total) * 100) : 0,
        independentRate,
        failureRate,
        revisitRate,
        avgTotalTimeMin: avg(t.totalTimes),
        needsAttention,
      };
    })
    .sort((a, b) => b.total - a.total);

  const totalAttempts = attempts.length;
  const acceptedAttempts = attempts.filter((a) => a.outcome === 'ACCEPTED');
  const independentAttempts = attempts.filter((a) => a.solvedIndependently);
  const independentAccepted = acceptedAttempts.filter((a) => a.solvedIndependently);
  const hintAssisted = attempts.filter((a) => a.solvingMode === 'HINT_ASSISTED');
  const editorialAssisted = attempts.filter((a) => a.solvingMode === 'EDITORIAL_ASSISTED');
  const firstSubmitAC = acceptedAttempts.filter((a) => a.submitCount === 1);

  const timeBreakdown = {
    avgReadingMin: avg(attempts.map((a) => a.readingTimeMin).filter((v): v is number => v !== null)),
    avgThinkingMin: avg(attempts.map((a) => a.thinkingTimeMin).filter((v): v is number => v !== null)),
    avgCodingMin: avg(attempts.map((a) => a.codingTimeMin).filter((v): v is number => v !== null)),
    avgDebugMin: avg(attempts.map((a) => a.debugTimeMin).filter((v): v is number => v !== null)),
    avgTotalMin: avg(attempts.map((a) => a.totalTimeMin).filter((v): v is number => v !== null)),
    acAvgTotalMin: avg(
      acceptedAttempts.map((a) => a.totalTimeMin).filter((v): v is number => v !== null)
    ),
    avgSubmitCount: avg(attempts.map((a) => a.submitCount)),
  };

  const datedAttempts = attempts.filter((a) => a.attemptedAt !== null);
  const byMonthMap = new Map<
    string,
    { month: string; attempts: number; accepted: number; independent: number; revisit: number }
  >();
  for (const a of datedAttempts) {
    const key = a.attemptedAt!.toISOString().slice(0, 7);
    let bucket = byMonthMap.get(key);
    if (!bucket) {
      bucket = { month: key, attempts: 0, accepted: 0, independent: 0, revisit: 0 };
      byMonthMap.set(key, bucket);
    }
    bucket.attempts++;
    if (a.outcome === 'ACCEPTED') bucket.accepted++;
    if (a.solvedIndependently) bucket.independent++;
    if (a.outcome !== 'ACCEPTED') bucket.revisit++;
  }
  const activityByMonth = Array.from(byMonthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const commentPatterns = extractMistakeSignals(
    comments.map((c) => ({
      id: c.id,
      problemId: c.problemId,
      content: c.content,
      problemTitle: c.problem.title,
      leetcodeNumber: c.problem.leetcodeNumber,
    })),
    5
  );

  return {
    overview: {
      totalProblems,
      solved: solvedCount,
      accepted: acceptedProblems,
      needsReview: needsReviewCount,
      inProgress: inProgressCount,
      failed: failedCount,
      notStarted: notStartedCount,
      completionPct,
      totalAttempts,
      datedAttemptsCount: datedAttempts.length,
      undatedAttemptsCount: totalAttempts - datedAttempts.length,
      totalComments: comments.length,
      totalReviews: reviews.length,
    },
    performance: {
      independentRate:
        totalAttempts > 0 ? round1((independentAttempts.length / totalAttempts) * 100) : null,
      independentAcceptedRate:
        acceptedAttempts.length > 0
          ? round1((independentAccepted.length / acceptedAttempts.length) * 100)
          : null,
      hintAssistedRate:
        totalAttempts > 0 ? round1((hintAssisted.length / totalAttempts) * 100) : null,
      editorialAssistedRate:
        totalAttempts > 0 ? round1((editorialAssisted.length / totalAttempts) * 100) : null,
      firstSubmitSuccessRate:
        acceptedAttempts.length > 0
          ? round1((firstSubmitAC.length / acceptedAttempts.length) * 100)
          : null,
      timeBreakdown,
    },
    byDifficulty,
    byTopic,
    weakTopics: byTopic.filter((t) => t.needsAttention),
    activityByMonth,
    commentPatterns,
  };
}

export async function getDashboardData() {
  const [analytics, recentAttempts, recentComments, reviewBacklog] = await Promise.all([
    getAnalyticsOverview(),
    prisma.attempt.findMany({
      orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
      take: 8,
      include: {
        problem: {
          select: { id: true, leetcodeNumber: true, title: true, difficulty: true, status: true },
        },
      },
    }),
    prisma.comment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: {
        problem: { select: { id: true, leetcodeNumber: true, title: true, difficulty: true } },
      },
    }),
    prisma.problem.findMany({
      where: { OR: [{ needsReview: true }, { status: 'NEEDS_REVIEW' }] },
      orderBy: [{ nextReviewAt: 'asc' }, { lastAttemptedAt: 'desc' }, { id: 'desc' }],
      take: 8,
      include: {
        topics: { include: { topic: true } },
        attempts: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    }),
  ]);

  return {
    overview: analytics.overview,
    performance: analytics.performance,
    byDifficulty: analytics.byDifficulty,
    weakTopics: analytics.weakTopics.slice(0, 6),
    commentPatterns: analytics.commentPatterns.slice(0, 5),
    recentAttempts,
    recentComments,
    reviewBacklog: reviewBacklog.map((p) => ({
      ...p,
      topics: p.topics.map((t) => t.topic),
      latestAttempt: p.attempts[0] ?? null,
    })),
  };
}
