import { prisma } from '../../db/index.js';

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function getIsoWeekStart(date: Date): Date {
  const utcDay = date.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday, 0, 0, 0, 0)
  );
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

interface ParsedNoteSections {
  idea: string | null;
  keyFormula: string | null;
  whereITripped: string[];
  remember: string[];
}

function parseStructuredNote(content: string, category: string): ParsedNoteSections {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  type SectionKey = 'none' | 'idea' | 'formula' | 'tripped' | 'remember' | 'other';
  let current: SectionKey = 'none';

  const ideaLines: string[] = [];
  const formulaLines: string[] = [];
  const trippedLines: string[] = [];
  const rememberLines: string[] = [];

  const headingMatchers: Array<{ key: SectionKey; regex: RegExp }> = [
    { key: 'idea', regex: /^(?:idea|approach|intuition)\s*:\s*(.*)$/i },
    { key: 'formula', regex: /^(?:key formula|formula|recurrence|query(?:\s*\([^)]*\))?)\s*:\s*(.*)$/i },
    { key: 'tripped', regex: /^(?:where i tripped|mistakes?|pitfalls?|why i failed|gotchas?)\s*:\s*(.*)$/i },
    { key: 'remember', regex: /^(?:remember|takeaways?|lessons?|key rules?|notes?)\s*:\s*(.*)$/i },
    { key: 'other', regex: /^(?:steps?|build(?:\s*\/\s*steps?)?|example|time|space|complexity)\s*:\s*(.*)$/i },
  ];

  const pushToSection = (sec: SectionKey, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (sec === 'idea') ideaLines.push(trimmed);
    else if (sec === 'formula') formulaLines.push(trimmed);
    else if (sec === 'tripped') trippedLines.push(trimmed.replace(/^[-*•]\s*/, ''));
    else if (sec === 'remember') rememberLines.push(trimmed.replace(/^[-*•]\s*/, ''));
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    let matchedHeading = false;
    for (const h of headingMatchers) {
      const m = line.match(h.regex);
      if (m) {
        current = h.key;
        if (m[1]?.trim()) {
          pushToSection(current, m[1]);
        }
        matchedHeading = true;
        break;
      }
    }
    if (!matchedHeading) {
      pushToSection(current, line);
    }
  }

  // Fallback for short freeform notes without headings based on comment category
  const cleanedRaw = content.trim();
  if (
    trippedLines.length === 0 &&
    rememberLines.length === 0 &&
    ideaLines.length === 0 &&
    cleanedRaw.length >= 8
  ) {
    if (category === 'MISTAKE') {
      trippedLines.push(cleanedRaw);
    } else if (category === 'INSIGHT' || category === 'REVIEW') {
      rememberLines.push(cleanedRaw);
    } else if (category === 'APPROACH') {
      ideaLines.push(cleanedRaw);
    }
  }

  return {
    idea: ideaLines.length > 0 ? ideaLines.join(' ') : null,
    keyFormula: formulaLines.length > 0 ? formulaLines.join('\n') : null,
    whereITripped: trippedLines,
    remember: rememberLines,
  };
}

const MISTAKE_PATTERNS: Array<{ key: string; label: string; tip: string; regex: RegExp }> = [
  {
    key: 'rushing',
    label: 'Rushing / skipping problem constraints',
    tip: 'Spend 2-3 minutes reading constraints, input bounds, and negative/empty cases before designing.',
    regex: /rush|constrain|read.*problem|not understand the text/i,
  },
  {
    key: 'overcomplicating',
    label: 'Overcomplicating the approach',
    tip: 'Write down the simplest brute-force invariant first, then optimize only the bottleneck.',
    regex: /complicat|simpler|3d way/i,
  },
  {
    key: 'optimal_gap',
    label: 'Suboptimal complexity / brute force first',
    tip: 'Map input size n to target Big-O before coding (e.g. n <= 10^5 implies O(n) or O(n log n)).',
    regex: /optimal|time complax|time complex|exceeds the time|tle|brute/i,
  },
  {
    key: 'implementation_gap',
    label: 'Understood idea but struggled to code it',
    tip: 'Write concise pseudocode with exact loop bounds and invariants before typing code.',
    regex: /struggle to wirte|struggle to write|not how to coded|can not code|equal sign|earse|off by one|edge case|index/i,
  },
  {
    key: 'dp_state',
    label: 'DP state / transition definition difficulty',
    tip: 'Explicitly define dp[i] in one English sentence, list base cases, and verify transition order.',
    regex: /dp function|definition for the problem|max hight|subarray sum divisible|state|transition|cooldown/i,
  },
];

export async function getAnalyticsOverview() {
  const [problems, attempts, comments, reviews, acceptedInsights] = await Promise.all([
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
    prisma.learningInsight.findMany({
      where: { reviewState: 'ACCEPTED' },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const totalProblems = problems.length;
  const solvedCount = problems.filter((p) => p.status === 'SOLVED').length;
  const needsReviewCount = problems.filter((p) => p.status === 'NEEDS_REVIEW' || p.needsReview).length;
  const inProgressCount = problems.filter((p) => p.status === 'IN_PROGRESS').length;
  const failedCount = problems.filter((p) => p.status === 'FAILED').length;
  const notStartedCount = problems.filter((p) => p.status === 'NOT_STARTED').length;

  // Accepted problems include SOLVED + NEEDS_REVIEW whose latest attempt is ACCEPTED
  const acceptedProblems = problems.filter((p) => p.attempts.some((a) => a.outcome === 'ACCEPTED')).length;
  const completionPct =
    totalProblems > 0 ? Math.round((acceptedProblems / totalProblems) * 1000) / 10 : 0;

  // Difficulty breakdown
  const difficulties = ['EASY', 'MEDIUM', 'HARD'] as const;
  const byDifficulty = difficulties.map((diff) => {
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
      completionPct: group.length > 0 ? Math.round((groupAccepted / group.length) * 1000) / 10 : 0,
      independentRate:
        groupAttempts.length > 0
          ? Math.round((independentCount / groupAttempts.length) * 1000) / 10
          : null,
      avgTotalTimeMin: avgTime,
    };
  });

  // Topic analysis (evidence-based: uses attempt outcomes, independence, and revisit flags)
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
        t.totalAttempts > 0 ? Math.round((t.independentAttempts / t.totalAttempts) * 1000) / 10 : null;
      const failureRate =
        t.totalAttempts > 0 ? Math.round((t.failedAttempts / t.totalAttempts) * 1000) / 10 : null;
      const revisitRate = t.total > 0 ? Math.round((t.needsReview / t.total) * 1000) / 10 : 0;
      // Evidence-based weakness flag: requires >= 2 attempts AND (failureRate >= 25% OR revisitRate >= 35% OR independentRate < 65%)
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
        completionPct: t.total > 0 ? Math.round((t.accepted / t.total) * 1000) / 10 : 0,
        independentRate,
        failureRate,
        revisitRate,
        avgTotalTimeMin: avg(t.totalTimes),
        needsAttention,
      };
    })
    .sort((a, b) => b.total - a.total);

  // Problem-solving performance metrics (only from real attempts)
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

  // Activity over time (only attempts with real recorded dates â€” never fabricated)
  const datedAttempts = attempts.filter((a) => a.attemptedAt !== null);
  const byMonthMap = new Map<
    string,
    { month: string; attempts: number; accepted: number; independent: number; revisit: number }
  >();
  for (const a of datedAttempts) {
    const key = a.attemptedAt!.toISOString().slice(0, 7); // YYYY-MM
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

  // Recurring mistake signals extracted deterministically from user comments
  const commentPatterns = MISTAKE_PATTERNS.map((mp) => {
    const matched = comments.filter((c) => mp.regex.test(c.content));
    return {
      key: mp.key,
      label: mp.label,
      count: matched.length,
      evidence: matched.slice(0, 5).map((c) => ({
        commentId: c.id,
        problemId: c.problemId,
        problemTitle: c.problem.title,
        excerpt: c.content.slice(0, 140),
      })),
    };
  })
    .filter((m) => m.count > 0)
    .sort((a, b) => b.count - a.count);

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
        totalAttempts > 0
          ? Math.round((independentAttempts.length / totalAttempts) * 1000) / 10
          : null,
      independentAcceptedRate:
        acceptedAttempts.length > 0
          ? Math.round((independentAccepted.length / acceptedAttempts.length) * 1000) / 10
          : null,
      hintAssistedRate:
        totalAttempts > 0 ? Math.round((hintAssisted.length / totalAttempts) * 1000) / 10 : null,
      editorialAssistedRate:
        totalAttempts > 0 ? Math.round((editorialAssisted.length / totalAttempts) * 1000) / 10 : null,
      firstSubmitSuccessRate:
        acceptedAttempts.length > 0
          ? Math.round((firstSubmitAC.length / acceptedAttempts.length) * 1000) / 10
          : null,
      timeBreakdown,
    },
    byDifficulty,
    byTopic,
    weakTopics: byTopic.filter((t) => t.needsAttention),
    activityByMonth,
    commentPatterns,
    acceptedInsights,
  };
}

export async function getDashboardData() {
  const [analytics, recentAttempts, recentComments, reviewBacklog, recentInsights] = await Promise.all([
    getAnalyticsOverview(),
    prisma.attempt.findMany({
      orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
      take: 8,
      include: {
        problem: { select: { id: true, leetcodeNumber: true, title: true, difficulty: true, status: true } },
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
      orderBy: [{ lastAttemptedAt: 'desc' }, { id: 'desc' }],
      take: 8,
      include: {
        topics: { include: { topic: true } },
        attempts: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    }),
    prisma.learningInsight.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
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
    recentInsights,
  };
}

export async function getWeeklyAnalytics(weekStartParam?: string) {
  const now = new Date();
  const currentWeekStart = getIsoWeekStart(now);

  let weekStart = currentWeekStart;
  if (weekStartParam) {
    const parsed = new Date(`${weekStartParam.slice(0, 10)}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) {
      weekStart = getIsoWeekStart(parsed);
    }
  }

  const weekEnd = new Date(weekStart.getTime() + 7 * 86_400_000 - 1);
  const prevWeekStart = new Date(weekStart.getTime() - 7 * 86_400_000);
  const prevWeekEnd = new Date(weekStart.getTime() - 1);
  const nextWeekStart = new Date(weekStart.getTime() + 7 * 86_400_000);

  const [allDatedAttempts, weekAttempts, prevWeekAttempts, weekNotesCount] = await Promise.all([
    prisma.attempt.findMany({
      where: { attemptedAt: { not: null } },
      select: { attemptedAt: true, problemId: true, outcome: true },
      orderBy: { attemptedAt: 'desc' },
    }),
    prisma.attempt.findMany({
      where: {
        attemptedAt: { gte: weekStart, lte: weekEnd },
      },
      orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        problem: {
          include: {
            topics: { include: { topic: true } },
            comments: { orderBy: { createdAt: 'desc' } },
          },
        },
      },
    }),
    prisma.attempt.findMany({
      where: {
        attemptedAt: { gte: prevWeekStart, lte: prevWeekEnd },
      },
      select: {
        problemId: true,
        outcome: true,
        solvedIndependently: true,
        totalTimeMin: true,
        submitCount: true,
      },
    }),
    prisma.comment.count({
      where: {
        createdAt: { gte: weekStart, lte: weekEnd },
      },
    }),
  ]);

  // Build available weeks dropdown (always include current week + every week with dated attempts)
  const weekBucketMap = new Map<
    string,
    {
      weekStart: string;
      weekEnd: string;
      attemptCount: number;
      problemIds: Set<number>;
      acceptedCount: number;
      failedCount: number;
    }
  >();

  const ensureWeekBucket = (ws: Date) => {
    const key = toIsoDate(ws);
    let bucket = weekBucketMap.get(key);
    if (!bucket) {
      const we = new Date(ws.getTime() + 6 * 86_400_000);
      bucket = {
        weekStart: key,
        weekEnd: toIsoDate(we),
        attemptCount: 0,
        problemIds: new Set<number>(),
        acceptedCount: 0,
        failedCount: 0,
      };
      weekBucketMap.set(key, bucket);
    }
    return bucket;
  };

  ensureWeekBucket(currentWeekStart);
  ensureWeekBucket(weekStart);

  for (const a of allDatedAttempts) {
    if (!a.attemptedAt) continue;
    const ws = getIsoWeekStart(a.attemptedAt);
    const bucket = ensureWeekBucket(ws);
    bucket.attemptCount++;
    bucket.problemIds.add(a.problemId);
    if (a.outcome === 'ACCEPTED') bucket.acceptedCount++;
    else bucket.failedCount++;
  }

  const availableWeeks = Array.from(weekBucketMap.values())
    .map((b) => ({
      weekStart: b.weekStart,
      weekEnd: b.weekEnd,
      attemptCount: b.attemptCount,
      problemCount: b.problemIds.size,
      acceptedCount: b.acceptedCount,
      failedCount: b.failedCount,
    }))
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));

  // Core KPIs for selected week
  const attemptCount = weekAttempts.length;
  const acceptedAttempts = weekAttempts.filter((a) => a.outcome === 'ACCEPTED');
  const failedAttempts = weekAttempts.filter((a) => a.outcome !== 'ACCEPTED');
  const independentAttempts = weekAttempts.filter((a) => a.solvedIndependently);
  const assistedAttempts = weekAttempts.filter(
    (a) => !a.solvedIndependently || a.usedHints || a.usedEditorial
  );
  const firstSubmitAC = acceptedAttempts.filter((a) => a.submitCount === 1);

  const uniqueProblemMap = new Map<number, (typeof weekAttempts)[number]['problem']>();
  for (const a of weekAttempts) {
    if (!uniqueProblemMap.has(a.problemId)) {
      uniqueProblemMap.set(a.problemId, a.problem);
    }
  }
  const uniqueProblems = Array.from(uniqueProblemMap.values());
  const solvedProblemsCount = uniqueProblems.filter((p) =>
    weekAttempts.some((a) => a.problemId === p.id && a.outcome === 'ACCEPTED')
  ).length;
  const revisitCount = uniqueProblems.filter(
    (p) => p.needsReview || p.status === 'NEEDS_REVIEW'
  ).length;

  const acRate = attemptCount > 0 ? round1((acceptedAttempts.length / attemptCount) * 100) : null;
  const independentRate =
    attemptCount > 0 ? round1((independentAttempts.length / attemptCount) * 100) : null;
  const firstSubmitAcRate =
    acceptedAttempts.length > 0
      ? round1((firstSubmitAC.length / acceptedAttempts.length) * 100)
      : null;

  const validTotalTimes = weekAttempts
    .map((a) => a.totalTimeMin)
    .filter((v): v is number => v !== null && v >= 0);
  const totalTimeMin = validTotalTimes.reduce((acc, v) => acc + v, 0);
  const avgTotalMin = avg(validTotalTimes);
  const avgReadingMin = avg(
    weekAttempts.map((a) => a.readingTimeMin).filter((v): v is number => v !== null && v >= 0)
  );
  const avgThinkingMin = avg(
    weekAttempts.map((a) => a.thinkingTimeMin).filter((v): v is number => v !== null && v >= 0)
  );
  const avgCodingMin = avg(
    weekAttempts.map((a) => a.codingTimeMin).filter((v): v is number => v !== null && v >= 0)
  );
  const avgDebugMin = avg(
    weekAttempts.map((a) => a.debugTimeMin).filter((v): v is number => v !== null && v >= 0)
  );
  const avgSubmitCount = avg(weekAttempts.map((a) => a.submitCount));

  // Previous week metrics for deltas
  const prevAttemptCount = prevWeekAttempts.length;
  const prevAcceptedCount = prevWeekAttempts.filter((a) => a.outcome === 'ACCEPTED').length;
  const prevIndependentCount = prevWeekAttempts.filter((a) => a.solvedIndependently).length;
  const prevAcRate =
    prevAttemptCount > 0 ? round1((prevAcceptedCount / prevAttemptCount) * 100) : null;
  const prevIndependentRate =
    prevAttemptCount > 0 ? round1((prevIndependentCount / prevAttemptCount) * 100) : null;
  const prevAvgTotalMin = avg(
    prevWeekAttempts.map((a) => a.totalTimeMin).filter((v): v is number => v !== null && v >= 0)
  );

  // Daily breakdown (Mon .. Sun)
  const dailyActivity = DAY_LABELS.map((day, idx) => {
    const dayStart = new Date(weekStart.getTime() + idx * 86_400_000);
    const dateKey = toIsoDate(dayStart);
    const dayAttempts = weekAttempts.filter(
      (a) => a.attemptedAt && toIsoDate(a.attemptedAt) === dateKey
    );
    const independentAc = dayAttempts.filter(
      (a) => a.outcome === 'ACCEPTED' && a.solvedIndependently
    ).length;
    const assistedAc = dayAttempts.filter(
      (a) => a.outcome === 'ACCEPTED' && !a.solvedIndependently
    ).length;
    const failed = dayAttempts.filter((a) => a.outcome !== 'ACCEPTED').length;
    const dayMinutes = dayAttempts.reduce((acc, a) => acc + (a.totalTimeMin ?? 0), 0);

    return {
      date: dateKey,
      day,
      independentAc,
      assistedAc,
      failed,
      totalAttempts: dayAttempts.length,
      totalTimeMin: dayMinutes,
    };
  });

  // Time phase breakdown & dominant bottleneck
  const phaseSums = {
    Reading: weekAttempts.reduce((acc, a) => acc + (a.readingTimeMin ?? 0), 0),
    Thinking: weekAttempts.reduce((acc, a) => acc + (a.thinkingTimeMin ?? 0), 0),
    Coding: weekAttempts.reduce((acc, a) => acc + (a.codingTimeMin ?? 0), 0),
    Debug: weekAttempts.reduce((acc, a) => acc + (a.debugTimeMin ?? 0), 0),
  };
  const totalPhaseMin =
    phaseSums.Reading + phaseSums.Thinking + phaseSums.Coding + phaseSums.Debug;

  const timePhases = [
    {
      phase: 'Reading',
      avgMin: avgReadingMin ?? 0,
      totalMin: phaseSums.Reading,
      sharePct: totalPhaseMin > 0 ? round1((phaseSums.Reading / totalPhaseMin) * 100) : 0,
    },
    {
      phase: 'Thinking',
      avgMin: avgThinkingMin ?? 0,
      totalMin: phaseSums.Thinking,
      sharePct: totalPhaseMin > 0 ? round1((phaseSums.Thinking / totalPhaseMin) * 100) : 0,
    },
    {
      phase: 'Coding',
      avgMin: avgCodingMin ?? 0,
      totalMin: phaseSums.Coding,
      sharePct: totalPhaseMin > 0 ? round1((phaseSums.Coding / totalPhaseMin) * 100) : 0,
    },
    {
      phase: 'Debug',
      avgMin: avgDebugMin ?? 0,
      totalMin: phaseSums.Debug,
      sharePct: totalPhaseMin > 0 ? round1((phaseSums.Debug / totalPhaseMin) * 100) : 0,
    },
  ];
  const dominantPhase =
    totalPhaseMin > 0
      ? [...timePhases].sort((a, b) => b.totalMin - a.totalMin)[0].phase
      : null;

  // Difficulty breakdown for the week
  const byDifficulty = (['EASY', 'MEDIUM', 'HARD'] as const).map((diff) => {
    const group = weekAttempts.filter((a) => a.problem.difficulty === diff);
    const ac = group.filter((a) => a.outcome === 'ACCEPTED').length;
    const indep = group.filter((a) => a.solvedIndependently).length;
    const avgMin = avg(group.map((a) => a.totalTimeMin).filter((v): v is number => v !== null && v >= 0));
    return {
      difficulty: diff,
      attempts: group.length,
      accepted: ac,
      failed: group.length - ac,
      independentRate: group.length > 0 ? round1((indep / group.length) * 100) : null,
      avgTotalMin: avgMin,
    };
  });

  // Topic breakdown & Gap Scoring for the week
  const topicAccum = new Map<
    string,
    {
      id: number;
      name: string;
      slug: string;
      problemIds: Set<number>;
      attemptCount: number;
      acceptedCount: number;
      failedCount: number;
      assistedCount: number;
      revisitProblemIds: Set<number>;
      totalTimes: number[];
      thinkingTimes: number[];
      debugTimes: number[];
      submits: number[];
      problems: Map<
        number,
        {
          id: number;
          leetcodeNumber: number | null;
          title: string;
          difficulty: string;
          outcome: string;
          totalTimeMin: number | null;
          needsReview: boolean;
        }
      >;
    }
  >();

  for (const a of weekAttempts) {
    const p = a.problem;
    for (const pt of p.topics) {
      const t = pt.topic;
      let entry = topicAccum.get(t.slug);
      if (!entry) {
        entry = {
          id: t.id,
          name: t.name,
          slug: t.slug,
          problemIds: new Set<number>(),
          attemptCount: 0,
          acceptedCount: 0,
          failedCount: 0,
          assistedCount: 0,
          revisitProblemIds: new Set<number>(),
          totalTimes: [],
          thinkingTimes: [],
          debugTimes: [],
          submits: [],
          problems: new Map(),
        };
        topicAccum.set(t.slug, entry);
      }
      entry.problemIds.add(p.id);
      entry.attemptCount++;
      if (a.outcome === 'ACCEPTED') entry.acceptedCount++;
      else entry.failedCount++;
      if (!a.solvedIndependently || a.usedHints || a.usedEditorial) entry.assistedCount++;
      if (p.needsReview || p.status === 'NEEDS_REVIEW') entry.revisitProblemIds.add(p.id);
      if (a.totalTimeMin !== null && a.totalTimeMin >= 0) entry.totalTimes.push(a.totalTimeMin);
      if (a.thinkingTimeMin !== null && a.thinkingTimeMin >= 0) entry.thinkingTimes.push(a.thinkingTimeMin);
      if (a.debugTimeMin !== null && a.debugTimeMin >= 0) entry.debugTimes.push(a.debugTimeMin);
      entry.submits.push(a.submitCount);

      if (!entry.problems.has(p.id)) {
        entry.problems.set(p.id, {
          id: p.id,
          leetcodeNumber: p.leetcodeNumber,
          title: p.title,
          difficulty: p.difficulty,
          outcome: a.outcome,
          totalTimeMin: a.totalTimeMin,
          needsReview: p.needsReview || p.status === 'NEEDS_REVIEW',
        });
      }
    }
  }

  const topicBreakdown = Array.from(topicAccum.values())
    .map((t) => {
      const problemCount = t.problemIds.size;
      const revisitProblems = t.revisitProblemIds.size;
      const tAcRate = round1((t.acceptedCount / t.attemptCount) * 100);
      const tIndependentRate = round1(((t.attemptCount - t.assistedCount) / t.attemptCount) * 100);
      const tAvgTotalMin = avg(t.totalTimes);
      const tAvgThinkingMin = avg(t.thinkingTimes);
      const tAvgDebugMin = avg(t.debugTimes);
      const tAvgSubmits = avg(t.submits);

      // Transparent Gap Score (0-100)
      const failScore = (t.failedCount / t.attemptCount) * 45;
      const assistedScore = (t.assistedCount / t.attemptCount) * 25;
      const revisitScore = problemCount > 0 ? (revisitProblems / problemCount) * 15 : 0;
      const timeScore =
        tAvgTotalMin === null ? 0 : tAvgTotalMin >= 45 ? 15 : tAvgTotalMin >= 30 ? 8 : 0;
      const gapScore = Math.min(100, Math.round(failScore + assistedScore + revisitScore + timeScore));

      const severity: 'HIGH' | 'MEDIUM' | 'LOW' =
        gapScore >= 50 ? 'HIGH' : gapScore >= 25 ? 'MEDIUM' : 'LOW';

      const reasons: string[] = [];
      if (t.failedCount > 0) reasons.push(`${t.failedCount}/${t.attemptCount} non-AC`);
      if (t.assistedCount > 0) reasons.push(`${tIndependentRate}% independent`);
      if (tAvgTotalMin !== null && tAvgTotalMin >= 30) reasons.push(`avg ${tAvgTotalMin}m`);
      if (tAvgDebugMin !== null && tAvgDebugMin >= 10) reasons.push(`${tAvgDebugMin}m avg debug`);
      if (revisitProblems > 0) reasons.push(`${revisitProblems} flagged revisit`);
      if (reasons.length === 0) reasons.push('Solved cleanly this week');

      return {
        topicId: t.id,
        name: t.name,
        slug: t.slug,
        problemCount,
        attemptCount: t.attemptCount,
        acceptedCount: t.acceptedCount,
        failedCount: t.failedCount,
        assistedCount: t.assistedCount,
        revisitCount: revisitProblems,
        acRate: tAcRate,
        independentRate: tIndependentRate,
        avgTotalMin: tAvgTotalMin,
        avgThinkingMin: tAvgThinkingMin,
        avgDebugMin: tAvgDebugMin,
        avgSubmits: tAvgSubmits,
        gapScore,
        severity,
        reasons,
        problems: Array.from(t.problems.values()),
      };
    })
    .sort((a, b) => b.gapScore - a.gapScore || b.attemptCount - a.attemptCount);

  const topicGaps = topicBreakdown.filter((t) => t.gapScore >= 25);

  // Process / Habit Gaps detected from timing, submissions, and independence
  const processGaps: Array<{
    key: string;
    severity: 'HIGH' | 'MEDIUM';
    title: string;
    evidence: string;
    recommendation: string;
  }> = [];

  if (attemptCount > 0) {
    const thinkingPhase = timePhases.find((p) => p.phase === 'Thinking')!;
    const debugPhase = timePhases.find((p) => p.phase === 'Debug')!;

    if (avgThinkingMin !== null && avgThinkingMin >= 20 && thinkingPhase.sharePct >= 45) {
      processGaps.push({
        key: 'thinking_bottleneck',
        severity: avgThinkingMin >= 30 ? 'HIGH' : 'MEDIUM',
        title: 'Pattern recognition & approach formulation bottleneck',
        evidence: `Thinking averaged ${avgThinkingMin}m/problem (${thinkingPhase.sharePct}% of total solve time).`,
        recommendation:
          'Timebox initial exploration to 15-20m. Map constraints to core patterns (prefix sum, sliding window, DP state) before diving into details.',
      });
    }

    if (avgDebugMin !== null && (avgDebugMin >= 10 || debugPhase.sharePct >= 22)) {
      processGaps.push({
        key: 'debug_bottleneck',
        severity: avgDebugMin >= 15 ? 'HIGH' : 'MEDIUM',
        title: 'Heavy debugging / implementation friction',
        evidence: `Debugging averaged ${avgDebugMin}m/problem (${debugPhase.sharePct}% of total solve time).`,
        recommendation:
          'Trace 2 small edge-case examples by hand (empty, 1 element, duplicates, boundary indices) before hitting Run.',
      });
    }

    if (avgSubmitCount !== null && avgSubmitCount >= 1.6) {
      processGaps.push({
        key: 'multi_submit',
        severity: avgSubmitCount >= 2.2 ? 'HIGH' : 'MEDIUM',
        title: 'Multiple submissions before clean pass',
        evidence: `Averaged ${avgSubmitCount} submissions per attempt (${firstSubmitAcRate ?? 0}% first-submit AC).`,
        recommendation:
          'Add a 60-second pre-submit checklist: base cases, off-by-one bounds, integer overflow, and negative numbers.',
      });
    }

    if (independentRate !== null && independentRate < 70) {
      processGaps.push({
        key: 'independence_gap',
        severity: independentRate < 50 ? 'HIGH' : 'MEDIUM',
        title: 'Reliance on hints or editorial',
        evidence: `Only ${independentRate}% of attempts (${independentAttempts.length}/${attemptCount}) were solved independently.`,
        recommendation:
          'Re-solve every assisted problem cold in 3-5 days without looking at notes to turn recognition into recall.',
      });
    }
  }

  // Comment-backed mistake patterns from problems worked this week
  const weekComments = uniqueProblems.flatMap((p) =>
    p.comments.map((c) => ({
      ...c,
      problemTitle: p.title,
      leetcodeNumber: p.leetcodeNumber,
    }))
  );

  const mistakeSignals = MISTAKE_PATTERNS.map((mp) => {
    const matched = weekComments.filter((c) => mp.regex.test(c.content));
    return {
      key: mp.key,
      label: mp.label,
      tip: mp.tip,
      count: matched.length,
      evidence: matched.slice(0, 4).map((c) => ({
        commentId: c.id,
        problemId: c.problemId,
        problemTitle: c.problemTitle,
        leetcodeNumber: c.leetcodeNumber,
        excerpt: c.content.slice(0, 140),
      })),
    };
  })
    .filter((m) => m.count > 0)
    .sort((a, b) => b.count - a.count);

  // Structured weekly notes extracted from comments on this week's problems
  const latestAttemptByProblem = new Map<number, (typeof weekAttempts)[number]>();
  for (const a of weekAttempts) {
    if (!latestAttemptByProblem.has(a.problemId)) {
      latestAttemptByProblem.set(a.problemId, a);
    }
  }

  const noteEntries: Array<{
    commentId: number;
    problemId: number;
    leetcodeNumber: number | null;
    problemTitle: string;
    difficulty: string;
    outcome: string;
    topics: string[];
    category: string;
    idea: string | null;
    keyFormula: string | null;
    whereITripped: string[];
    remember: string[];
    rawContent: string;
    createdAt: string;
  }> = [];

  const trippedPoints: Array<{
    commentId: number;
    problemId: number;
    leetcodeNumber: number | null;
    problemTitle: string;
    difficulty: string;
    text: string;
  }> = [];

  const rememberPoints: Array<{
    commentId: number;
    problemId: number;
    leetcodeNumber: number | null;
    problemTitle: string;
    difficulty: string;
    text: string;
  }> = [];

  const problemsMissingNotes: Array<{
    id: number;
    leetcodeNumber: number | null;
    title: string;
    difficulty: string;
    outcome: string;
  }> = [];

  for (const p of uniqueProblems) {
    const latestAtt = latestAttemptByProblem.get(p.id);
    const outcome = latestAtt?.outcome ?? 'ACCEPTED';
    const meaningfulComments = p.comments.filter((c) => c.content.trim().length >= 8);

    if (meaningfulComments.length === 0) {
      problemsMissingNotes.push({
        id: p.id,
        leetcodeNumber: p.leetcodeNumber,
        title: p.title,
        difficulty: p.difficulty,
        outcome,
      });
      continue;
    }

    for (const c of meaningfulComments) {
      const parsed = parseStructuredNote(c.content, c.category);
      noteEntries.push({
        commentId: c.id,
        problemId: p.id,
        leetcodeNumber: p.leetcodeNumber,
        problemTitle: p.title,
        difficulty: p.difficulty,
        outcome,
        topics: p.topics.map((pt) => pt.topic.name),
        category: c.category,
        idea: parsed.idea,
        keyFormula: parsed.keyFormula,
        whereITripped: parsed.whereITripped,
        remember: parsed.remember,
        rawContent: c.content,
        createdAt: c.createdAt.toISOString(),
      });

      for (const text of parsed.whereITripped) {
        trippedPoints.push({
          commentId: c.id,
          problemId: p.id,
          leetcodeNumber: p.leetcodeNumber,
          problemTitle: p.title,
          difficulty: p.difficulty,
          text,
        });
      }

      for (const text of parsed.remember) {
        rememberPoints.push({
          commentId: c.id,
          problemId: p.id,
          leetcodeNumber: p.leetcodeNumber,
          problemTitle: p.title,
          difficulty: p.difficulty,
          text,
        });
      }
    }
  }

  // Hardest / Most Difficult Problems This Week (ranked by Friction Score)
  const problemAttemptGroups = new Map<number, typeof weekAttempts>();
  for (const a of weekAttempts) {
    const list = problemAttemptGroups.get(a.problemId) ?? [];
    list.push(a);
    problemAttemptGroups.set(a.problemId, list);
  }

  const rankedProblems = Array.from(problemAttemptGroups.entries())
    .map(([problemId, pAttempts]) => {
      const latest = pAttempts[0];
      const p = latest.problem;
      const hadFailure = pAttempts.some((a) => a.outcome !== 'ACCEPTED');
      const hadAccepted = pAttempts.some((a) => a.outcome === 'ACCEPTED');
      const wasAssisted = pAttempts.some(
        (a) => !a.solvedIndependently || a.usedHints || a.usedEditorial
      );
      const maxTotalMin = Math.max(...pAttempts.map((a) => a.totalTimeMin ?? 0));
      const maxThinkingMin = Math.max(...pAttempts.map((a) => a.thinkingTimeMin ?? 0));
      const maxDebugMin = Math.max(...pAttempts.map((a) => a.debugTimeMin ?? 0));
      const totalSubmits = pAttempts.reduce((acc, a) => acc + a.submitCount, 0);
      const lowConfidence =
        (p.confidence !== null && p.confidence <= 2) ||
        pAttempts.some((a) => a.confidence !== null && a.confidence <= 2);
      const needsRevisit = p.needsReview || p.status === 'NEEDS_REVIEW';

      let frictionScore = 0;
      const frictionReasons: string[] = [];

      if (hadFailure && !hadAccepted) {
        frictionScore += 35;
        frictionReasons.push(latest.outcome.replace(/_/g, ' '));
      } else if (hadFailure) {
        frictionScore += 20;
        frictionReasons.push('Failed attempt');
      }

      if (wasAssisted) {
        frictionScore += 20;
        frictionReasons.push(
          pAttempts.some((a) => a.usedEditorial)
            ? 'Editorial'
            : pAttempts.some((a) => a.usedHints)
              ? 'Hints'
              : 'Assisted'
        );
      }

      if (maxTotalMin >= 60) {
        frictionScore += 25;
        frictionReasons.push(`${maxTotalMin}m total`);
      } else if (maxTotalMin >= 35) {
        frictionScore += 15;
        frictionReasons.push(`${maxTotalMin}m total`);
      }

      if (maxDebugMin >= 15) {
        frictionScore += 12;
        frictionReasons.push(`${maxDebugMin}m debug`);
      } else if (maxDebugMin >= 10) {
        frictionScore += 6;
        frictionReasons.push(`${maxDebugMin}m debug`);
      }

      if (maxThinkingMin >= 30) {
        frictionScore += 8;
        frictionReasons.push(`${maxThinkingMin}m think`);
      }

      if (totalSubmits >= 3) {
        frictionScore += 15;
        frictionReasons.push(`${totalSubmits} submits`);
      } else if (totalSubmits === 2) {
        frictionScore += 8;
        frictionReasons.push('2 submits');
      }

      if (lowConfidence) {
        frictionScore += 12;
        frictionReasons.push('Low confidence');
      }

      if (needsRevisit) {
        frictionScore += 10;
        frictionReasons.push('Needs revisit');
      }

      frictionScore = Math.min(100, frictionScore);

      const latestComment = p.comments[0] ?? null;
      const latestWeekAttemptMs = latest.attemptedAt?.getTime() ?? 0;
      const retriedAndFixed =
        (hadFailure || wasAssisted) &&
        p.status === 'SOLVED' &&
        !needsRevisit &&
        ((p.lastSolvedAt !== null && p.lastSolvedAt.getTime() > latestWeekAttemptMs) ||
          (hadAccepted && !needsRevisit));

      return {
        id: problemId,
        leetcodeNumber: p.leetcodeNumber,
        title: p.title,
        difficulty: p.difficulty,
        status: p.status,
        needsReview: needsRevisit,
        nextReviewAt: p.nextReviewAt ? p.nextReviewAt.toISOString() : null,
        retriedAndFixed,
        topics: p.topics.map((pt) => ({ name: pt.topic.name, slug: pt.topic.slug })),
        attemptCount: pAttempts.length,
        latestAttemptAt: latest.attemptedAt?.toISOString() ?? null,
        latestOutcome: latest.outcome,
        solvedIndependently: !wasAssisted,
        submitCount: totalSubmits,
        readingTimeMin: latest.readingTimeMin,
        thinkingTimeMin: latest.thinkingTimeMin,
        codingTimeMin: latest.codingTimeMin,
        debugTimeMin: latest.debugTimeMin,
        totalTimeMin: latest.totalTimeMin,
        frictionScore,
        frictionReasons,
        latestNote: latestComment ? latestComment.content.slice(0, 180) : null,
      };
    })
    .sort((a, b) => b.frictionScore - a.frictionScore || (b.totalTimeMin ?? 0) - (a.totalTimeMin ?? 0));

  const hardestProblems = rankedProblems.filter((p) => p.frictionScore >= 20).slice(0, 6);

  // Actionable Practice Plan for Next Week
  const revisitThisWeek = rankedProblems
    .filter((p) => p.latestOutcome !== 'ACCEPTED' || !p.solvedIndependently || p.needsReview || p.retriedAndFixed)
    .map((p) => {
      const actionParts: string[] = [];
      if (p.retriedAndFixed) actionParts.push('Solved cleanly on revisit');
      else if (p.latestOutcome !== 'ACCEPTED') actionParts.push('Re-solve to clean AC');
      else if (!p.solvedIndependently) actionParts.push('Cold re-solve without hints');
      else actionParts.push('Timed review for confidence');

      if (!p.retriedAndFixed) {
        if (p.debugTimeMin !== null && p.debugTimeMin >= 10) {
          actionParts.push(`watch edge-case debugging (${p.debugTimeMin}m)`);
        } else if (p.thinkingTimeMin !== null && p.thinkingTimeMin >= 25) {
          actionParts.push(`focus on faster pattern recognition (${p.thinkingTimeMin}m think)`);
        } else if (p.submitCount >= 2) {
          actionParts.push(`aim for 1st-submit pass (${p.submitCount} submits)`);
        }
      }

      return {
        id: p.id,
        leetcodeNumber: p.leetcodeNumber,
        title: p.title,
        difficulty: p.difficulty,
        topics: p.topics,
        frictionScore: p.frictionScore,
        frictionReasons: p.frictionReasons,
        nextReviewAt: p.nextReviewAt,
        retriedAndFixed: p.retriedAndFixed,
        action: actionParts.join(' · '),
      };
    });

  // Pull concrete unsolved/revisit drill problems from DB matching this week's gap topics
  const gapTopicIds = (topicGaps.length > 0 ? topicGaps : topicBreakdown.slice(0, 3)).map(
    (t) => t.topicId
  );
  const weekProblemIds = Array.from(uniqueProblemMap.keys());

  let recommendedNext: Array<{
    id: number;
    leetcodeNumber: number | null;
    title: string;
    difficulty: string;
    status: string;
    nextReviewAt: string | null;
    matchedGapTopics: string[];
    reason: string;
  }> = [];

  if (gapTopicIds.length > 0) {
    const gapTopicNameById = new Map(
      (topicGaps.length > 0 ? topicGaps : topicBreakdown.slice(0, 3)).map((t) => [t.topicId, t.name])
    );
    const candidates = await prisma.problem.findMany({
      where: {
        id: { notIn: weekProblemIds },
        status: { in: ['NOT_STARTED', 'NEEDS_REVIEW', 'FAILED'] },
        topics: { some: { topicId: { in: gapTopicIds } } },
      },
      include: {
        topics: { include: { topic: true } },
      },
      take: 40,
    });

    const diffWeight: Record<string, number> = { EASY: 1, MEDIUM: 2, HARD: 3 };
    const scoredCandidates = candidates
      .map((p) => {
        const matched = p.topics
          .filter((pt) => gapTopicNameById.has(pt.topicId))
          .map((pt) => pt.topic.name);
        return {
          id: p.id,
          leetcodeNumber: p.leetcodeNumber,
          title: p.title,
          difficulty: p.difficulty,
          status: p.status,
          nextReviewAt: p.nextReviewAt ? p.nextReviewAt.toISOString() : null,
          matchedGapTopics: matched,
          reason:
            p.status === 'NEEDS_REVIEW' || p.status === 'FAILED'
              ? `Previously struggled — reinforces ${matched.join(', ')}`
              : `Targeted drill for weekly gap: ${matched.join(', ')}`,
          sortScore:
            matched.length * 10 +
            (p.status === 'NEEDS_REVIEW' ? 5 : 0) -
            (diffWeight[p.difficulty] ?? 2),
        };
      })
      .sort((a, b) => b.sortScore - a.sortScore);

    // Diversify across gap topics so recommendations don't all come from one topic
    const picked: typeof recommendedNext = [];
    const topicPickCount = new Map<string, number>();
    for (const c of scoredCandidates) {
      if (picked.length >= 6) break;
      const primaryTopic = c.matchedGapTopics[0] ?? 'other';
      const used = topicPickCount.get(primaryTopic) ?? 0;
      if (used >= 2 && scoredCandidates.length > 6) continue;
      topicPickCount.set(primaryTopic, used + 1);
      picked.push({
        id: c.id,
        leetcodeNumber: c.leetcodeNumber,
        title: c.title,
        difficulty: c.difficulty,
        status: c.status,
        nextReviewAt: c.nextReviewAt,
        matchedGapTopics: c.matchedGapTopics,
        reason: c.reason,
      });
    }
    recommendedNext = picked;
  }

  return {
    week: {
      weekStart: toIsoDate(weekStart),
      weekEnd: toIsoDate(new Date(weekStart.getTime() + 6 * 86_400_000)),
      prevWeekStart: toIsoDate(prevWeekStart),
      nextWeekStart: toIsoDate(nextWeekStart),
      isCurrentWeek: toIsoDate(weekStart) === toIsoDate(currentWeekStart),
      hasNextWeek: nextWeekStart.getTime() <= currentWeekStart.getTime(),
    },
    availableWeeks,
    summary: {
      attemptCount,
      uniqueProblemCount: uniqueProblems.length,
      acceptedCount: acceptedAttempts.length,
      failedCount: failedAttempts.length,
      solvedProblemsCount,
      assistedCount: assistedAttempts.length,
      acRate,
      independentRate,
      firstSubmitAcRate,
      totalTimeMin,
      avgTotalMin,
      avgReadingMin,
      avgThinkingMin,
      avgCodingMin,
      avgDebugMin,
      avgSubmitCount,
      revisitCount,
      notesWrittenCount: weekNotesCount,
      dominantPhase,
    },
    previousWeek: {
      attemptCount: prevAttemptCount,
      acRate: prevAcRate,
      independentRate: prevIndependentRate,
      avgTotalMin: prevAvgTotalMin,
      deltas: {
        attemptCount: attemptCount - prevAttemptCount,
        acRate: acRate !== null && prevAcRate !== null ? round1(acRate - prevAcRate) : null,
        independentRate:
          independentRate !== null && prevIndependentRate !== null
            ? round1(independentRate - prevIndependentRate)
            : null,
        avgTotalMin:
          avgTotalMin !== null && prevAvgTotalMin !== null
            ? round1(avgTotalMin - prevAvgTotalMin)
            : null,
      },
    },
    dailyActivity,
    timePhases,
    byDifficulty,
    topicBreakdown,
    gaps: {
      topics: topicGaps,
      process: processGaps,
      mistakes: mistakeSignals,
    },
    hardestProblems,
    practicePlan: {
      revisitThisWeek,
      recommendedNext,
    },
    weeklyNotes: {
      totalNotes: noteEntries.length,
      trippedPoints,
      rememberPoints,
      entries: noteEntries,
      problemsMissingNotes,
    },
    problems: [...rankedProblems].sort((a, b) =>
      (b.latestAttemptAt ?? '').localeCompare(a.latestAttemptAt ?? '')
    ),
  };
}
