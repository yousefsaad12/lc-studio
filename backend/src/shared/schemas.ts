import { z } from 'zod';
import {
  AI_SCOPES,
  ATTEMPT_OUTCOMES,
  COMMENT_CATEGORIES,
  DIFFICULTIES,
  GRAPH_ORIGINS,
  INSIGHT_CATEGORIES,
  KNOWLEDGE_EDGE_TYPES,
  KNOWLEDGE_NODE_TYPES,
  PROBLEM_STATUSES,
  REVIEW_STATUSES,
  SOLVING_MODES,
} from './constants.js';

export const createProblemSchema = z.object({
  title: z.string().trim().min(1).max(250),
  leetcodeNumber: z.number().int().positive().nullable().optional(),
  leetcodeUrl: z.string().url().nullable().optional().or(z.literal('')),
  difficulty: z.enum(DIFFICULTIES).default('MEDIUM'),
  status: z.enum(PROBLEM_STATUSES).default('NOT_STARTED'),
  needsReview: z.boolean().default(false),
  confidence: z.number().int().min(1).max(5).nullable().optional(),
  nextReviewAt: z.string().datetime().nullable().optional(),
  topics: z.array(z.string().trim().min(1).max(80)).default([]),
});

export const updateProblemSchema = createProblemSchema.partial();

export const bulkUpdateProblemsSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1),
  status: z.enum(PROBLEM_STATUSES).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  needsReview: z.boolean().optional(),
  confidence: z.number().int().min(1).max(5).nullable().optional(),
  addTopics: z.array(z.string().trim().min(1)).optional(),
});

export const createAttemptSchema = z.object({
  problemId: z.number().int().positive(),
  attemptedAt: z.string().datetime().nullable().optional(),
  outcome: z.enum(ATTEMPT_OUTCOMES),
  solvingMode: z.enum(SOLVING_MODES).default('INDEPENDENT'),
  solvedIndependently: z.boolean().default(true),
  usedHints: z.boolean().default(false),
  usedEditorial: z.boolean().default(false),
  submitCount: z.number().int().min(0).max(99).default(1),
  readingTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  thinkingTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  codingTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  debugTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  totalTimeMin: z.number().int().min(0).max(1200).nullable().optional(),
  initialApproach: z.string().max(2000).nullable().optional(),
  finalApproach: z.string().max(2000).nullable().optional(),
  timeComplexity: z.string().max(80).nullable().optional(),
  spaceComplexity: z.string().max(80).nullable().optional(),
  confidence: z.number().int().min(1).max(5).nullable().optional(),
  lessonsLearned: z.string().max(4000).nullable().optional(),
  markForReview: z.boolean().optional(),
});

export const createCommentSchema = z.object({
  problemId: z.number().int().positive(),
  attemptId: z.number().int().positive().nullable().optional(),
  category: z.enum(COMMENT_CATEGORIES).default('GENERAL'),
  content: z.string().trim().min(1).max(8000),
});

export const updateCommentSchema = z.object({
  category: z.enum(COMMENT_CATEGORIES).optional(),
  content: z.string().trim().min(1).max(8000).optional(),
});

export const createReviewSchema = z.object({
  problemId: z.number().int().positive(),
  scheduledFor: z.string().datetime().nullable().optional(),
  status: z.enum(REVIEW_STATUSES).default('PENDING'),
  outcome: z.string().max(500).nullable().optional(),
  confidenceBefore: z.number().int().min(1).max(5).nullable().optional(),
  confidenceAfter: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const scheduleReviewSchema = z.object({
  problemId: z.number().int().positive(),
  days: z.number().int().min(0).max(365).optional(),
  scheduledFor: z.string().nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const completeReviewSchema = z.object({
  problemId: z.number().int().positive(),
  result: z.enum(['SOLVED_SOLO', 'SOLVED_ASSISTED', 'STILL_STRUGGLED']),
  rescheduleDays: z.number().int().min(0).max(365).optional(),
  confidenceAfter: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const updateReviewSchema = createReviewSchema.omit({ problemId: true }).partial();

export const createGraphNodeSchema = z.object({
  type: z.enum(KNOWLEDGE_NODE_TYPES),
  label: z.string().trim().min(1).max(150),
  description: z.string().max(2000).nullable().optional(),
  origin: z.enum(GRAPH_ORIGINS).default('USER_CONFIRMED'),
});

export const createGraphEdgeSchema = z.object({
  sourceId: z.number().int().positive(),
  targetId: z.number().int().positive(),
  relationType: z.enum(KNOWLEDGE_EDGE_TYPES),
  origin: z.enum(GRAPH_ORIGINS).default('USER_CONFIRMED'),
  confidence: z.number().min(0).max(1).nullable().optional(),
  evidenceSummary: z.string().max(1000).nullable().optional(),
  evidenceCommentIds: z.array(z.number().int().positive()).default([]),
});

export const reviewGraphEdgeSchema = z.object({
  reviewState: z.enum(['APPROVED', 'REJECTED']),
});

export const triggerAIAnalysisSchema = z.object({
  provider: z.string().min(1).default('gemini-cli'),
  scope: z.enum(AI_SCOPES),
  problemId: z.number().int().positive().optional(),
  problemIds: z.array(z.number().int().positive()).optional(),
  topic: z.string().min(1).optional(),
  days: z.number().int().min(1).max(365).optional(),
});

export const reviewInsightSchema = z.object({
  reviewState: z.enum(['ACCEPTED', 'REJECTED', 'PENDING']),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().min(1).max(4000).optional(),
  category: z.enum(INSIGHT_CATEGORIES).optional(),
});

// Strict schema for validating structured AI JSON responses
export const aiStructuredOutputSchema = z.object({
  summary: z.string().optional().default(''),
  insights: z
    .array(
      z.object({
        category: z.enum(INSIGHT_CATEGORIES).catch('CONCEPT'),
        title: z.string().min(1).max(200),
        description: z.string().min(1).max(4000),
        confidence: z.number().min(0).max(1).default(0.75),
        evidence: z
          .array(
            z.object({
              problemId: z.number().int().positive().optional(),
              commentId: z.number().int().positive().optional(),
              quote: z.string().max(500).optional(),
            })
          )
          .default([]),
      })
    )
    .default([]),
  relationships: z
    .array(
      z.object({
        sourceKey: z.string().min(1),
        sourceType: z.enum(KNOWLEDGE_NODE_TYPES).catch('PROBLEM'),
        sourceLabel: z.string().min(1).max(150),
        targetKey: z.string().min(1),
        targetType: z.enum(KNOWLEDGE_NODE_TYPES).catch('CONCEPT'),
        targetLabel: z.string().min(1).max(150),
        relationType: z.enum(KNOWLEDGE_EDGE_TYPES).catch('SHARES_CONCEPT'),
        confidence: z.number().min(0).max(1).default(0.75),
        evidenceSummary: z.string().max(500).default(''),
        evidenceCommentIds: z.array(z.number().int().positive()).default([]),
      })
    )
    .default([]),
  recommendations: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        reason: z.string().min(1).max(2000),
        relatedProblemIds: z.array(z.number().int().positive()).default([]),
      })
    )
    .default([]),
  weeklySections: z
    .object({
      repeatedMistakes: z.array(z.string()).default([]),
      difficultPatterns: z.array(z.string()).default([]),
      improvingConcepts: z.array(z.string()).default([]),
      weakConcepts: z.array(z.string()).default([]),
      independenceAssessment: z.string().default(''),
      revisitProblems: z.array(z.string()).default([]),
      nextWeekFocus: z.array(z.string()).default([]),
    })
    .optional(),
});

export type AIStructuredOutput = z.infer<typeof aiStructuredOutputSchema>;
export type CreateProblemInput = z.infer<typeof createProblemSchema>;
export type UpdateProblemInput = z.infer<typeof updateProblemSchema>;
export type CreateAttemptInput = z.infer<typeof createAttemptSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
