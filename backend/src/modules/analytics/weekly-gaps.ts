import { BOTTLENECK_MESSAGES, PRACTICE_ACTION_TEXT } from '../../config/messages.js';
import { avg, round1 } from '../../lib/dates.js';
import type { TimePhaseStat, WeekAttemptRecord } from './weekly.types.js';

export function buildTopicBreakdown(weekAttempts: WeekAttemptRecord[]) {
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

  return Array.from(topicAccum.values())
    .map((t) => {
      const problemCount = t.problemIds.size;
      const revisitProblems = t.revisitProblemIds.size;
      const acRate = round1((t.acceptedCount / t.attemptCount) * 100);
      const independentRate = round1(((t.attemptCount - t.assistedCount) / t.attemptCount) * 100);
      const avgTotalMin = avg(t.totalTimes);
      const avgThinkingMin = avg(t.thinkingTimes);
      const avgDebugMin = avg(t.debugTimes);
      const avgSubmits = avg(t.submits);

      const failScore = (t.failedCount / t.attemptCount) * 45;
      const assistedScore = (t.assistedCount / t.attemptCount) * 25;
      const revisitScore = problemCount > 0 ? (revisitProblems / problemCount) * 15 : 0;
      const timeScore =
        avgTotalMin === null ? 0 : avgTotalMin >= 45 ? 15 : avgTotalMin >= 30 ? 8 : 0;
      const gapScore = Math.min(100, Math.round(failScore + assistedScore + revisitScore + timeScore));
      const severity: 'HIGH' | 'MEDIUM' | 'LOW' =
        gapScore >= 50 ? 'HIGH' : gapScore >= 25 ? 'MEDIUM' : 'LOW';

      const reasons: string[] = [];
      if (t.failedCount > 0) reasons.push(`${t.failedCount}/${t.attemptCount} non-AC`);
      if (t.assistedCount > 0) reasons.push(`${independentRate}% independent`);
      if (avgTotalMin !== null && avgTotalMin >= 30) reasons.push(`avg ${avgTotalMin}m`);
      if (avgDebugMin !== null && avgDebugMin >= 10) reasons.push(`${avgDebugMin}m avg debug`);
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
        acRate,
        independentRate,
        avgTotalMin,
        avgThinkingMin,
        avgDebugMin,
        avgSubmits,
        gapScore,
        severity,
        reasons,
        problems: Array.from(t.problems.values()),
      };
    })
    .sort((a, b) => b.gapScore - a.gapScore || b.attemptCount - a.attemptCount);
}

export type TopicBreakdownItem = ReturnType<typeof buildTopicBreakdown>[number];

export function detectProcessBottlenecks(stats: {
  attemptCount: number;
  independentCount: number;
  independentRate: number | null;
  firstSubmitAcRate: number | null;
  avgThinkingMin: number | null;
  avgDebugMin: number | null;
  avgSubmitCount: number | null;
  timePhases: TimePhaseStat[];
}) {
  const gaps: Array<{
    key: string;
    severity: 'HIGH' | 'MEDIUM';
    title: string;
    evidence: string;
    recommendation: string;
  }> = [];

  if (stats.attemptCount === 0) return gaps;

  const thinkingPhase = stats.timePhases.find((p) => p.phase === 'Thinking')!;
  const debugPhase = stats.timePhases.find((p) => p.phase === 'Debug')!;

  if (stats.avgThinkingMin !== null && stats.avgThinkingMin >= 20 && thinkingPhase.sharePct >= 45) {
    gaps.push({
      key: BOTTLENECK_MESSAGES.thinking.key,
      severity: stats.avgThinkingMin >= 30 ? 'HIGH' : 'MEDIUM',
      title: BOTTLENECK_MESSAGES.thinking.title,
      evidence: BOTTLENECK_MESSAGES.thinking.evidence(stats.avgThinkingMin, thinkingPhase.sharePct),
      recommendation: BOTTLENECK_MESSAGES.thinking.recommendation,
    });
  }

  if (stats.avgDebugMin !== null && (stats.avgDebugMin >= 10 || debugPhase.sharePct >= 22)) {
    gaps.push({
      key: BOTTLENECK_MESSAGES.debugging.key,
      severity: stats.avgDebugMin >= 15 ? 'HIGH' : 'MEDIUM',
      title: BOTTLENECK_MESSAGES.debugging.title,
      evidence: BOTTLENECK_MESSAGES.debugging.evidence(stats.avgDebugMin, debugPhase.sharePct),
      recommendation: BOTTLENECK_MESSAGES.debugging.recommendation,
    });
  }

  if (stats.avgSubmitCount !== null && stats.avgSubmitCount >= 1.6) {
    gaps.push({
      key: BOTTLENECK_MESSAGES.multiSubmit.key,
      severity: stats.avgSubmitCount >= 2.2 ? 'HIGH' : 'MEDIUM',
      title: BOTTLENECK_MESSAGES.multiSubmit.title,
      evidence: BOTTLENECK_MESSAGES.multiSubmit.evidence(
        stats.avgSubmitCount,
        stats.firstSubmitAcRate ?? 0
      ),
      recommendation: BOTTLENECK_MESSAGES.multiSubmit.recommendation,
    });
  }

  if (stats.independentRate !== null && stats.independentRate < 70) {
    gaps.push({
      key: BOTTLENECK_MESSAGES.independence.key,
      severity: stats.independentRate < 50 ? 'HIGH' : 'MEDIUM',
      title: BOTTLENECK_MESSAGES.independence.title,
      evidence: BOTTLENECK_MESSAGES.independence.evidence(
        stats.independentRate,
        stats.independentCount,
        stats.attemptCount
      ),
      recommendation: BOTTLENECK_MESSAGES.independence.recommendation,
    });
  }

  return gaps;
}
