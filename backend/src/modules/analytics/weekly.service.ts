import { prisma } from '../../db/index.js';
import { avg, DAY_LABELS, getIsoWeekStart, round1, toIsoDate } from '../../lib/dates.js';
import { DIFFICULTIES } from '../../schemas/enums.js';
import { buildWeeklyNotes, extractMistakeSignals } from './notes-parser.js';
import { buildTopicBreakdown, detectProcessBottlenecks } from './weekly-gaps.js';
import { buildBacklogDrills, buildRevisitPlan, rankWeeklyProblems } from './weekly-practice.js';
import type { TimePhaseStat, WeekAttemptRecord, WeeklyProblemRecord } from './weekly.types.js';

function buildAvailableWeeks(
  allDatedAttempts: Array<{ attemptedAt: Date | null; problemId: number; outcome: string }>,
  currentWeekStart: Date,
  selectedWeekStart: Date
) {
  const bucketMap = new Map<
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

  const ensure = (ws: Date) => {
    const key = toIsoDate(ws);
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = {
        weekStart: key,
        weekEnd: toIsoDate(new Date(ws.getTime() + 6 * 86_400_000)),
        attemptCount: 0,
        problemIds: new Set<number>(),
        acceptedCount: 0,
        failedCount: 0,
      };
      bucketMap.set(key, bucket);
    }
    return bucket;
  };

  ensure(currentWeekStart);
  ensure(selectedWeekStart);

  for (const a of allDatedAttempts) {
    if (!a.attemptedAt) continue;
    const bucket = ensure(getIsoWeekStart(a.attemptedAt));
    bucket.attemptCount++;
    bucket.problemIds.add(a.problemId);
    if (a.outcome === 'ACCEPTED') bucket.acceptedCount++;
    else bucket.failedCount++;
  }

  return Array.from(bucketMap.values())
    .map((b) => ({
      weekStart: b.weekStart,
      weekEnd: b.weekEnd,
      attemptCount: b.attemptCount,
      problemCount: b.problemIds.size,
      acceptedCount: b.acceptedCount,
      failedCount: b.failedCount,
    }))
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

function buildTimePhases(
  weekAttempts: WeekAttemptRecord[],
  avgs: { reading: number | null; thinking: number | null; coding: number | null; debug: number | null }
): { timePhases: TimePhaseStat[]; dominantPhase: string | null } {
  const sums = {
    Reading: weekAttempts.reduce((acc, a) => acc + (a.readingTimeMin ?? 0), 0),
    Thinking: weekAttempts.reduce((acc, a) => acc + (a.thinkingTimeMin ?? 0), 0),
    Coding: weekAttempts.reduce((acc, a) => acc + (a.codingTimeMin ?? 0), 0),
    Debug: weekAttempts.reduce((acc, a) => acc + (a.debugTimeMin ?? 0), 0),
  };
  const total = sums.Reading + sums.Thinking + sums.Coding + sums.Debug;
  const pct = (n: number) => (total > 0 ? round1((n / total) * 100) : 0);

  const timePhases: TimePhaseStat[] = [
    { phase: 'Reading', avgMin: avgs.reading ?? 0, totalMin: sums.Reading, sharePct: pct(sums.Reading) },
    { phase: 'Thinking', avgMin: avgs.thinking ?? 0, totalMin: sums.Thinking, sharePct: pct(sums.Thinking) },
    { phase: 'Coding', avgMin: avgs.coding ?? 0, totalMin: sums.Coding, sharePct: pct(sums.Coding) },
    { phase: 'Debug', avgMin: avgs.debug ?? 0, totalMin: sums.Debug, sharePct: pct(sums.Debug) },
  ];

  const dominantPhase =
    total > 0 ? [...timePhases].sort((a, b) => b.totalMin - a.totalMin)[0].phase : null;

  return { timePhases, dominantPhase };
}

export async function getWeeklyAnalytics(weekStartParam?: string) {
  const currentWeekStart = getIsoWeekStart(new Date());
  let weekStart = currentWeekStart;

  if (weekStartParam) {
    const parsed = new Date(`${weekStartParam.slice(0, 10)}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) weekStart = getIsoWeekStart(parsed);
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
      where: { attemptedAt: { gte: weekStart, lte: weekEnd } },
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
      where: { attemptedAt: { gte: prevWeekStart, lte: prevWeekEnd } },
      select: {
        problemId: true,
        outcome: true,
        solvedIndependently: true,
        totalTimeMin: true,
        submitCount: true,
      },
    }),
    prisma.comment.count({
      where: { createdAt: { gte: weekStart, lte: weekEnd } },
    }),
  ]);

  const availableWeeks = buildAvailableWeeks(allDatedAttempts, currentWeekStart, weekStart);

  // Deduplicate problems worked this week
  const uniqueProblemMap = new Map<number, WeeklyProblemRecord>();
  const latestAttemptByProblem = new Map<number, WeekAttemptRecord>();
  for (const a of weekAttempts) {
    if (!uniqueProblemMap.has(a.problemId)) {
      uniqueProblemMap.set(a.problemId, a.problem);
      latestAttemptByProblem.set(a.problemId, a);
    }
  }
  const uniqueProblems = Array.from(uniqueProblemMap.values());

  // Core KPIs
  const attemptCount = weekAttempts.length;
  const acceptedAttempts = weekAttempts.filter((a) => a.outcome === 'ACCEPTED');
  const failedAttempts = weekAttempts.filter((a) => a.outcome !== 'ACCEPTED');
  const independentAttempts = weekAttempts.filter((a) => a.solvedIndependently);
  const assistedAttempts = weekAttempts.filter(
    (a) => !a.solvedIndependently || a.usedHints || a.usedEditorial
  );
  const firstSubmitAC = acceptedAttempts.filter((a) => a.submitCount === 1);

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
    acceptedAttempts.length > 0 ? round1((firstSubmitAC.length / acceptedAttempts.length) * 100) : null;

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

  const { timePhases, dominantPhase } = buildTimePhases(weekAttempts, {
    reading: avgReadingMin,
    thinking: avgThinkingMin,
    coding: avgCodingMin,
    debug: avgDebugMin,
  });

  // Previous week comparison
  const prevAttemptCount = prevWeekAttempts.length;
  const prevAcRate =
    prevAttemptCount > 0
      ? round1((prevWeekAttempts.filter((a) => a.outcome === 'ACCEPTED').length / prevAttemptCount) * 100)
      : null;
  const prevIndependentRate =
    prevAttemptCount > 0
      ? round1((prevWeekAttempts.filter((a) => a.solvedIndependently).length / prevAttemptCount) * 100)
      : null;
  const prevAvgTotalMin = avg(
    prevWeekAttempts.map((a) => a.totalTimeMin).filter((v): v is number => v !== null && v >= 0)
  );

  // Daily Mon-Sun & difficulty slices
  const dailyActivity = DAY_LABELS.map((day, idx) => {
    const dateKey = toIsoDate(new Date(weekStart.getTime() + idx * 86_400_000));
    const dayAttempts = weekAttempts.filter(
      (a) => a.attemptedAt && toIsoDate(a.attemptedAt) === dateKey
    );
    return {
      date: dateKey,
      day,
      independentAc: dayAttempts.filter((a) => a.outcome === 'ACCEPTED' && a.solvedIndependently).length,
      assistedAc: dayAttempts.filter((a) => a.outcome === 'ACCEPTED' && !a.solvedIndependently).length,
      failed: dayAttempts.filter((a) => a.outcome !== 'ACCEPTED').length,
      totalAttempts: dayAttempts.length,
      totalTimeMin: dayAttempts.reduce((acc, a) => acc + (a.totalTimeMin ?? 0), 0),
    };
  });

  const byDifficulty = DIFFICULTIES.map((diff) => {
    const group = weekAttempts.filter((a) => a.problem.difficulty === diff);
    const ac = group.filter((a) => a.outcome === 'ACCEPTED').length;
    return {
      difficulty: diff,
      attempts: group.length,
      accepted: ac,
      failed: group.length - ac,
      independentRate:
        group.length > 0
          ? round1((group.filter((a) => a.solvedIndependently).length / group.length) * 100)
          : null,
      avgTotalMin: avg(
        group.map((a) => a.totalTimeMin).filter((v): v is number => v !== null && v >= 0)
      ),
    };
  });

  // Delegate gaps, notes, problem friction & backlog drills to focused modules
  const topicBreakdown = buildTopicBreakdown(weekAttempts);
  const topicGaps = topicBreakdown.filter((t) => t.gapScore >= 25);
  const processGaps = detectProcessBottlenecks({
    attemptCount,
    independentCount: independentAttempts.length,
    independentRate,
    firstSubmitAcRate,
    avgThinkingMin,
    avgDebugMin,
    avgSubmitCount,
    timePhases,
  });

  const mistakeSignals = extractMistakeSignals(
    uniqueProblems.flatMap((p) =>
      p.comments.map((c) => ({
        id: c.id,
        problemId: c.problemId,
        content: c.content,
        problemTitle: p.title,
        leetcodeNumber: p.leetcodeNumber,
      }))
    ),
    4
  );

  const weeklyNotes = buildWeeklyNotes(uniqueProblems, latestAttemptByProblem);
  const rankedProblems = rankWeeklyProblems(weekAttempts);
  const hardestProblems = rankedProblems.filter((p) => p.frictionScore >= 20).slice(0, 6);
  const revisitThisWeek = buildRevisitPlan(rankedProblems);
  const recommendedNext = await buildBacklogDrills(
    topicGaps.length > 0 ? topicGaps : topicBreakdown.slice(0, 3),
    Array.from(uniqueProblemMap.keys())
  );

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
    weeklyNotes,
    problems: [...rankedProblems].sort((a, b) =>
      (b.latestAttemptAt ?? '').localeCompare(a.latestAttemptAt ?? '')
    ),
  };
}
