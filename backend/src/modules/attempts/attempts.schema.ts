import { z } from 'zod';
import { ATTEMPT_OUTCOMES, SOLVING_MODES } from '../../schemas/enums.js';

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

export const upsertLatestAttemptSchema = z.object({
  outcome: z.enum(ATTEMPT_OUTCOMES).optional(),
  submitCount: z.number().int().min(0).max(99).optional(),
  readingTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  thinkingTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  codingTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  debugTimeMin: z.number().int().min(0).max(600).nullable().optional(),
  totalTimeMin: z.number().int().min(0).max(1200).nullable().optional(),
  solvedIndependently: z.boolean().optional(),
  attemptedAt: z.string().nullable().optional(),
});

export type CreateAttemptInput = z.infer<typeof createAttemptSchema>;
export type UpsertLatestAttemptInput = z.infer<typeof upsertLatestAttemptSchema>;
