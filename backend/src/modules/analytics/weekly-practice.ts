import { prisma } from '../../db/index.js';
import { PRACTICE_ACTION_TEXT } from '../../config/messages.js';
import type { TopicBreakdownItem } from './weekly-gaps.js';
import type { WeekAttemptRecord } from './weekly.types.js';

export function rankWeeklyProblems(weekAttempts: WeekAttemptRecord[]) {
  const groups = new Map<number, WeekAttemptRecord[]>();
  for (const a of weekAttempts) {
    const list = groups.get(a.problemId) ?? [];
    list.push(a);
    groups.set(a.problemId, list);
  }

  return Array.from(groups.entries())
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
}

export type RankedWeeklyProblem = ReturnType<typeof rankWeeklyProblems>[number];

export function buildRevisitPlan(rankedProblems: RankedWeeklyProblem[]) {
  return rankedProblems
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
}

export async function buildBacklogDrills(
  gapTargets: TopicBreakdownItem[],
  excludeProblemIds: number[]
) {
  const gapTopicIds = gapTargets.map((t) => t.topicId);
  if (gapTopicIds.length === 0) return [];

  const gapTopicNameById = new Map(gapTargets.map((t) => [t.topicId, t.name]));
  const candidates = await prisma.problem.findMany({
    where: {
      id: { notIn: excludeProblemIds },
      status: { in: ['NOT_STARTED', 'NEEDS_REVIEW', 'FAILED'] },
      topics: { some: { topicId: { in: gapTopicIds } } },
    },
    include: { topics: { include: { topic: true } } },
    take: 40,
  });

  const diffWeight: Record<string, number> = { EASY: 1, MEDIUM: 2, HARD: 3 };
  const scored = candidates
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

  const picked: Array<Omit<(typeof scored)[number], 'sortScore'>> = [];
  const topicPickCount = new Map<string, number>();

  for (const c of scored) {
    if (picked.length >= 6) break;
    const primary = c.matchedGapTopics[0] ?? 'other';
    const used = topicPickCount.get(primary) ?? 0;
    if (used >= 2 && scored.length > 6) continue;
    topicPickCount.set(primary, used + 1);
    const { sortScore: _ignored, ...item } = c;
    picked.push(item);
  }

  return picked;
}
