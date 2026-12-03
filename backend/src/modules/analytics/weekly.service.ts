import { prisma } from '../../db/index.js';
import { BOTTLENECK_MESSAGES, PRACTICE_ACTION_TEXT } from '../../config/messages.js';
import { avg, DAY_LABELS, getIsoWeekStart, round1, toIsoDate } from '../../lib/dates.js';
import { DIFFICULTIES } from '../../schemas/index.js';
import { extractMistakeSignals, parseStructuredNote } from './notes-parser.js';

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

  // Available active weeks list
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
      bucket = {
        weekStart: key,
        weekEnd: toIsoDate(new Date(ws.getTime() + 6 * 86_400_000)),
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
    const bucket = ensureWeekBucket(getIsoWeekStart(a.attemptedAt));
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

  // Core KPIs
  const attemptCount = weekAttempts.length;
  const acceptedAttempts = weekAttempts.filter((a) => a.outcome === 'ACCEPTED');
  const failedAttempts = weekAttempts.filter((a) => a.outcome !== 'ACCEPTED');
  const independentAttempts = weekAttempts.filter((a) => a.solvedIndependently);
  const assistedAttempts = weekAttempts.filter(
    (a) => !a.solvedIndependently || a.usedHints || a.usedEditorial
  );
  const firstSubmitAC = acceptedAttempts.filter((a) => a.submitCount === 1);

  const uniqueProblemMap = new Map<number, (typeof weekAttempts)[number]['problem']>();
  const latestAttemptByProblem = new Map<number, (typeof weekAttempts)[number]>();
  for (const a of weekAttempts) {
    if (!uniqueProblemMap.has(a.problemId)) {
      uniqueProblemMap.set(a.problemId, a.problem);
      latestAttemptByProblem.set(a.problemId, a);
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

  // Previous week comparison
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

  // Time phase breakdown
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
    totalPhaseMin > 0 ? [...timePhases].sort((a, b) => b.totalMin - a.totalMin)[0].phase : null;

  const byDifficulty = DIFFICULTIES.map((diff) => {
    const group = weekAttempts.filter((a) => a.problem.difficulty === diff);
    const ac = group.filter((a) => a.outcome === 'ACCEPTED').length;
    const indep = group.filter((a) => a.solvedIndependently).length;
    return {
      difficulty: diff,
      attempts: group.length,
      accepted: ac,
      failed: group.length - ac,
      independentRate: group.length > 0 ? round1((indep / group.length) * 100) : null,
      avgTotalMin: avg(
        group.map((a) => a.totalTimeMin).filter((v): v is number => v !== null && v >= 0)
      ),
    };
  });

  // Topic breakdown & Gap Scoring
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
      if (reasons.length === 0) reasons.push(PRACTICE_ACTION_TEXT.cleanTopic);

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

  // Process / Habit Bottlenecks (using shared message templates)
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
        key: BOTTLENECK_MESSAGES.thinking.key,
        severity: avgThinkingMin >= 30 ? 'HIGH' : 'MEDIUM',
        title: BOTTLENECK_MESSAGES.thinking.title,
        evidence: BOTTLENECK_MESSAGES.thinking.evidence(avgThinkingMin, thinkingPhase.sharePct),
        recommendation: BOTTLENECK_MESSAGES.thinking.recommendation,
      });
    }

    if (avgDebugMin !== null && (avgDebugMin >= 10 || debugPhase.sharePct >= 22)) {
      processGaps.push({
        key: BOTTLENECK_MESSAGES.debugging.key,
        severity: avgDebugMin >= 15 ? 'HIGH' : 'MEDIUM',
        title: BOTTLENECK_MESSAGES.debugging.title,
        evidence: BOTTLENECK_MESSAGES.debugging.evidence(avgDebugMin, debugPhase.sharePct),
        recommendation: BOTTLENECK_MESSAGES.debugging.recommendation,
      });
    }

    if (avgSubmitCount !== null && avgSubmitCount >= 1.6) {
      processGaps.push({
        key: BOTTLENECK_MESSAGES.multiSubmit.key,
        severity: avgSubmitCount >= 2.2 ? 'HIGH' : 'MEDIUM',
        title: BOTTLENECK_MESSAGES.multiSubmit.title,
        evidence: BOTTLENECK_MESSAGES.multiSubmit.evidence(avgSubmitCount, firstSubmitAcRate ?? 0),
        recommendation: BOTTLENECK_MESSAGES.multiSubmit.recommendation,
      });
    }

    if (independentRate !== null && independentRate < 70) {
      processGaps.push({
        key: BOTTLENECK_MESSAGES.independence.key,
        severity: independentRate < 50 ? 'HIGH' : 'MEDIUM',
        title: BOTTLENECK_MESSAGES.independence.title,
        evidence: BOTTLENECK_MESSAGES.independence.evidence(
          independentRate,
          independentAttempts.length,
          attemptCount
        ),
        recommendation: BOTTLENECK_MESSAGES.independence.recommendation,
      });
    }
  }

  // Comment mistake patterns & structured weekly notes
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
    const outcome = latestAttemptByProblem.get(p.id)?.outcome ?? 'ACCEPTED';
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

  // Friction ranking for problems worked this week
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
        latestNote: p.comments[0] ? p.comments[0].content.slice(0, 180) : null,
      };
    })
    .sort((a, b) => b.frictionScore - a.frictionScore || (b.totalTimeMin ?? 0) - (a.totalTimeMin ?? 0));

  const hardestProblems = rankedProblems.filter((p) => p.frictionScore >= 20).slice(0, 6);

  const revisitThisWeek = rankedProblems
    .filter((p) => p.latestOutcome !== 'ACCEPTED' || !p.solvedIndependently || p.needsReview || p.retriedAndFixed)
    .map((p) => {
      const actionParts: string[] = [];
      if (p.retriedAndFixed) actionParts.push(PRACTICE_ACTION_TEXT.fixed);
      else if (p.latestOutcome !== 'ACCEPTED') actionParts.push(PRACTICE_ACTION_TEXT.retryToAc);
      else if (!p.solvedIndependently) actionParts.push(PRACTICE_ACTION_TEXT.coldResolve);
      else actionParts.push(PRACTICE_ACTION_TEXT.timedReview);

      if (!p.retriedAndFixed) {
        if (p.debugTimeMin !== null && p.debugTimeMin >= 10) {
          actionParts.push(PRACTICE_ACTION_TEXT.watchDebug(p.debugTimeMin));
        } else if (p.thinkingTimeMin !== null && p.thinkingTimeMin >= 25) {
          actionParts.push(PRACTICE_ACTION_TEXT.watchThinking(p.thinkingTimeMin));
        } else if (p.submitCount >= 2) {
          actionParts.push(PRACTICE_ACTION_TEXT.watchSubmits(p.submitCount));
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

  // Pull backlog drills matching this week's gap topics
  const gapTargets = topicGaps.length > 0 ? topicGaps : topicBreakdown.slice(0, 3);
  const gapTopicIds = gapTargets.map((t) => t.topicId);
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
    const gapTopicNameById = new Map(gapTargets.map((t) => [t.topicId, t.name]));
    const candidates = await prisma.problem.findMany({
      where: {
        id: { notIn: weekProblemIds },
        status: { in: ['NOT_STARTED', 'NEEDS_REVIEW', 'FAILED'] },
        topics: { some: { topicId: { in: gapTopicIds } } },
      },
      include: { topics: { include: { topic: true } } },
      take: 40,
    });

    const diffWeight: Record<string, number> = { EASY: 1, MEDIUM: 2, HARD: 3 };
    const scoredCandidates = candidates
      .map((p) => {
        const matched = p.topics
          .filter((pt) => gapTopicNameById.has(pt.topicId))
          .map((pt) => pt.topic.name);
        const joined = matched.join(', ');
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
              ? PRACTICE_ACTION_TEXT.drillPreviouslyStruggled(joined)
              : PRACTICE_ACTION_TEXT.drillTargetedGap(joined),
          sortScore:
            matched.length * 10 +
            (p.status === 'NEEDS_REVIEW' ? 5 : 0) -
            (diffWeight[p.difficulty] ?? 2),
        };
      })
      .sort((a, b) => b.sortScore - a.sortScore);

    const picked: typeof recommendedNext = [];
    const topicPickCount = new Map<string, number>();
    for (const c of scoredCandidates) {
      if (picked.length >= 6) break;
      const primary = c.matchedGapTopics[0] ?? 'other';
      const used = topicPickCount.get(primary) ?? 0;
      if (used >= 2 && scoredCandidates.length > 6) continue;
      topicPickCount.set(primary, used + 1);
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
