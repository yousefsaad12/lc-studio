import { prisma } from '../../db/index.js';
import type { AIScope, AIStructuredOutput } from '../../shared/index.js';
import { AppError } from '../../lib/errors.js';
import { slugify } from '../../lib/slug.js';
import { getAIProvider, type AIProviderConfig } from './ai.provider.js';

const activeControllers = new Map<number, AbortController>();

async function getSavedProviderConfig(): Promise<AIProviderConfig> {
  const pref = await prisma.userPreference.findUnique({ where: { key: 'ai_config' } });
  if (!pref) return { executablePath: 'gemini', timeoutMs: 120_000 };
  try {
    return JSON.parse(pref.valueJson) as AIProviderConfig;
  } catch {
    return { executablePath: 'gemini', timeoutMs: 120_000 };
  }
}

async function buildAnalysisContext(params: {
  scope: AIScope;
  problemId?: number;
  problemIds?: number[];
  topic?: string;
  days?: number;
}) {
  let where: Record<string, unknown> = {};
  if (params.scope === 'SINGLE_PROBLEM' && params.problemId) {
    where = { id: params.problemId };
  } else if (params.scope === 'SELECTED_PROBLEMS' && params.problemIds?.length) {
    where = { id: { in: params.problemIds } };
  } else if (params.scope === 'TOPIC' && params.topic) {
    where = { topics: { some: { topic: { slug: slugify(params.topic) } } } };
  } else if (params.scope === 'RECENT_COMMENTS') {
    where = { comments: { some: {} } };
  } else if (params.scope === 'WEEKLY_REVIEW') {
    const cutoff = new Date(Date.now() - (params.days ?? 14) * 86400 * 1000);
    where = {
      OR: [
        { lastAttemptedAt: { gte: cutoff } },
        { comments: { some: { createdAt: { gte: cutoff } } } },
      ],
    };
  }

  let problems = await prisma.problem.findMany({
    where,
    orderBy: [{ lastAttemptedAt: 'desc' }, { updatedAt: 'desc' }],
    take: params.scope === 'FULL_HISTORY' ? 120 : 40,
    include: {
      topics: { include: { topic: { select: { name: true, slug: true } } } },
      attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 3 },
      comments: { orderBy: { createdAt: 'desc' }, take: 5 },
      reviews: { orderBy: { createdAt: 'desc' }, take: 2 },
    },
  });

  // Fallback for weekly review if no attempts in last 14 days: use latest 25 attempted problems and note data sufficiency
  let dataSufficiencyNote: string | null = null;
  if (params.scope === 'WEEKLY_REVIEW' && problems.length < 3) {
    dataSufficiencyNote = `Only ${problems.length} problem(s) had recorded activity in the last ${params.days ?? 14} days; expanded context to most recent tracked problems.`;
    problems = await prisma.problem.findMany({
      where: { OR: [{ attempts: { some: {} } }, { comments: { some: {} } }] },
      orderBy: [{ lastAttemptedAt: 'desc' }, { id: 'desc' }],
      take: 25,
      include: {
        topics: { include: { topic: { select: { name: true, slug: true } } } },
        attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 3 },
        comments: { orderBy: { createdAt: 'desc' }, take: 5 },
        reviews: { orderBy: { createdAt: 'desc' }, take: 2 },
      },
    });
  }

  const acceptedInsights = await prisma.learningInsight.findMany({
    where: { reviewState: 'ACCEPTED' },
    take: 15,
    select: { category: true, title: true, description: true },
  });

  const compactRecords = problems.map((p) => ({
    problemId: p.id,
    leetcodeNumber: p.leetcodeNumber,
    title: p.title,
    difficulty: p.difficulty,
    status: p.status,
    needsReview: p.needsReview,
    topics: p.topics.map((t) => t.topic.name),
    attempts: p.attempts.map((a) => ({
      outcome: a.outcome,
      solvingMode: a.solvingMode,
      solvedIndependently: a.solvedIndependently,
      submitCount: a.submitCount,
      readingMin: a.readingTimeMin,
      thinkingMin: a.thinkingTimeMin,
      codingMin: a.codingTimeMin,
      debugMin: a.debugTimeMin,
      totalMin: a.totalTimeMin,
      attemptedAt: a.attemptedAt?.toISOString().slice(0, 10) ?? null,
    })),
    comments: p.comments.map((c) => ({
      commentId: c.id,
      category: c.category,
      content: c.content,
    })),
  }));

  const prompt = [
    'You are a Principal Algorithms Coach analyzing a single engineer\'s real LeetCode practice logs.',
    'Analyze ONLY the evidence provided below. Never fabricate problem IDs or comment IDs.',
    'Return ONLY a single valid JSON object matching this exact structure:',
    JSON.stringify(
      {
        summary: 'Concise overall engineering diagnosis',
        insights: [
          {
            category: 'MISTAKE | PATTERN | CONCEPT | MISCONCEPTION | KNOWLEDGE_GAP | STRATEGY | COMPLEXITY | IMPLEMENTATION | IMPROVEMENT | RECOMMENDATION',
            title: 'Short actionable title',
            description: 'Evidence-backed explanation',
            confidence: 0.85,
            evidence: [{ problemId: 1, commentId: 1, quote: 'short excerpt' }],
          },
        ],
        relationships: [
          {
            sourceKey: 'problem:1',
            sourceType: 'PROBLEM',
            sourceLabel: 'Problem Title',
            targetKey: 'mistake:example',
            targetType: 'MISTAKE | CONCEPT | PATTERN | KNOWLEDGE_GAP | MISCONCEPTION',
            targetLabel: 'Short Label',
            relationType: 'EXPOSES_MISTAKE | USES_PATTERN | SHARES_CONCEPT | INDICATES_GAP | RECURRING_DIFFICULTY',
            confidence: 0.8,
            evidenceSummary: 'Why this relationship exists',
            evidenceCommentIds: [1],
          },
        ],
        recommendations: [
          { title: 'Next practice focus', reason: 'Grounded in evidence', relatedProblemIds: [1] },
        ],
        weeklySections:
          params.scope === 'WEEKLY_REVIEW'
            ? {
                repeatedMistakes: ['...'],
                difficultPatterns: ['...'],
                improvingConcepts: ['...'],
                weakConcepts: ['...'],
                independenceAssessment: '...',
                revisitProblems: ['...'],
                nextWeekFocus: ['...'],
              }
            : undefined,
      },
      null,
      2
    ),
    `\nScope: ${params.scope}`,
    `Previously Accepted Insights: ${JSON.stringify(acceptedInsights)}`,
    `Learning Records (${compactRecords.length} problems):`,
    JSON.stringify(compactRecords),
  ].join('\n');

  return {
    prompt,
    problemCount: compactRecords.length,
    commentCount: compactRecords.reduce((acc, p) => acc + p.comments.length, 0),
    dataSufficiencyNote,
  };
}

async function persistProposedOutput(
  runId: number,
  providerId: string,
  scope: AIScope,
  parsed: AIStructuredOutput,
  dataSufficiencyNote: string | null
) {
  let insightsCreated = 0;
  let edgesCreated = 0;

  for (const ins of parsed.insights) {
    const firstEv = ins.evidence[0];
    await prisma.learningInsight.create({
      data: {
        aiRunId: runId,
        problemId: firstEv?.problemId ?? null,
        commentId: firstEv?.commentId ?? null,
        category: ins.category,
        title: ins.title,
        description: ins.description,
        confidence: ins.confidence,
        evidenceJson: JSON.stringify(ins.evidence),
        provider: providerId,
        analysisVersion: 'v1',
        reviewState: 'PENDING',
      },
    });
    insightsCreated++;
  }

  for (const rec of parsed.recommendations) {
    await prisma.learningInsight.create({
      data: {
        aiRunId: runId,
        problemId: rec.relatedProblemIds[0] ?? null,
        category: 'RECOMMENDATION',
        title: rec.title,
        description: rec.reason,
        confidence: 0.8,
        evidenceJson: JSON.stringify(rec.relatedProblemIds.map((pid) => ({ problemId: pid }))),
        provider: providerId,
        analysisVersion: 'v1',
        reviewState: 'PENDING',
      },
    });
    insightsCreated++;
  }

  for (const rel of parsed.relationships) {
    if (rel.sourceKey === rel.targetKey) continue;
    const srcNode = await prisma.knowledgeNode.upsert({
      where: { key: rel.sourceKey },
      update: {},
      create: {
        key: rel.sourceKey,
        type: rel.sourceType,
        label: rel.sourceLabel,
        origin: 'AI_SUGGESTED',
        reviewState: 'PENDING',
      },
    });
    const tgtNode = await prisma.knowledgeNode.upsert({
      where: { key: rel.targetKey },
      update: {},
      create: {
        key: rel.targetKey,
        type: rel.targetType,
        label: rel.targetLabel,
        origin: 'AI_SUGGESTED',
        reviewState: 'PENDING',
      },
    });

    try {
      await prisma.knowledgeEdge.upsert({
        where: {
          sourceId_targetId_relationType: {
            sourceId: srcNode.id,
            targetId: tgtNode.id,
            relationType: rel.relationType,
          },
        },
        update: {},
        create: {
          sourceId: srcNode.id,
          targetId: tgtNode.id,
          relationType: rel.relationType,
          origin: 'AI_SUGGESTED',
          reviewState: 'PENDING',
          confidence: rel.confidence,
          evidenceSummary: rel.evidenceSummary,
          evidenceCommentIdsJson:
            rel.evidenceCommentIds.length > 0 ? JSON.stringify(rel.evidenceCommentIds) : null,
          aiRunId: runId,
        },
      });
      edgesCreated++;
    } catch {
      // skip duplicate or invalid edge
    }
  }

  let weeklyReport = null;
  if (scope === 'WEEKLY_REVIEW') {
    const now = new Date();
    const weekStart = new Date(now.getTime() - 7 * 86400 * 1000);
    weeklyReport = await prisma.weeklyReport.create({
      data: {
        aiRunId: runId,
        weekStart,
        weekEnd: now,
        summary: parsed.summary || 'Weekly learning analysis completed.',
        reportJson: JSON.stringify({
          sections: parsed.weeklySections ?? null,
          insights: parsed.insights,
          recommendations: parsed.recommendations,
        }),
        dataSufficiencyNote,
      },
    });
  }

  return { insightsCreated, edgesCreated, weeklyReport };
}

export async function triggerAIAnalysis(params: {
  provider: string;
  scope: AIScope;
  problemId?: number;
  problemIds?: number[];
  topic?: string;
  days?: number;
}) {
  const provider = getAIProvider(params.provider);
  const config = await getSavedProviderConfig();
  const context = await buildAnalysisContext(params);

  if (context.problemCount === 0) {
    throw new AppError(
      400,
      'INSUFFICIENT_DATA',
      'No matching problems found for this analysis scope.'
    );
  }

  const run = await prisma.aIAnalysisRun.create({
    data: {
      provider: provider.id,
      scope: params.scope,
      scopeParamsJson: JSON.stringify(params),
      status: 'RUNNING',
      promptSummary: `Scope=${params.scope}, Problems=${context.problemCount}, Comments=${context.commentCount}`,
      startedAt: new Date(),
    },
  });

  const controller = new AbortController();
  activeControllers.set(run.id, controller);

  try {
    const { rawOutput, parsed } = await provider.runPrompt(context.prompt, {
      ...config,
      signal: controller.signal,
    });

    const persisted = await persistProposedOutput(
      run.id,
      provider.id,
      params.scope,
      parsed,
      context.dataSufficiencyNote
    );

    const completed = await prisma.aIAnalysisRun.update({
      where: { id: run.id },
      data: {
        status: 'COMPLETED',
        rawOutput: rawOutput.slice(0, 50_000),
        validatedOutputJson: JSON.stringify(parsed),
        completedAt: new Date(),
      },
    });

    return {
      run: completed,
      persisted,
      dataSufficiencyNote: context.dataSufficiencyNote,
    };
  } catch (err) {
    const isCancelled = err instanceof AppError && err.code === 'AI_CANCELLED';
    await prisma.aIAnalysisRun.update({
      where: { id: run.id },
      data: {
        status: isCancelled ? 'CANCELLED' : 'FAILED',
        errorMessage: (err as Error).message,
        completedAt: new Date(),
      },
    });
    throw err;
  } finally {
    activeControllers.delete(run.id);
  }
}

export function cancelAIAnalysis(runId: number) {
  const controller = activeControllers.get(runId);
  if (!controller) return { cancelled: false };
  controller.abort();
  return { cancelled: true };
}
