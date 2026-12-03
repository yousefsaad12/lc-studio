import { z } from 'zod';
import {
  ATTEMPT_OUTCOMES,
  COMMENT_CATEGORIES,
  DIFFICULTIES,
  GRAPH_ORIGINS,
  KNOWLEDGE_EDGE_TYPES,
  KNOWLEDGE_NODE_TYPES,
  PROBLEM_STATUSES,
  REVIEW_STATUSES,
  SOLVING_MODES,
} from './enums.js';

export * from './enums.js';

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

export type CreateProblemInput = z.infer<typeof createProblemSchema>;
export type UpdateProblemInput = z.infer<typeof updateProblemSchema>;
export type CreateAttemptInput = z.infer<typeof createAttemptSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type ScheduleReviewInput = z.infer<typeof scheduleReviewSchema>;
export type CompleteReviewInput = z.infer<typeof completeReviewSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
