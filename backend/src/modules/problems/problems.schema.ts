import { z } from 'zod';
import { DIFFICULTIES, PROBLEM_STATUSES } from '../../schemas/enums.js';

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

export const listProblemsQuerySchema = z.object({
  search: z.string().optional(),
  difficulty: z.string().optional(),
  status: z.string().optional(),
  topic: z.string().optional(),
  needsReview: z.string().optional(),
  independent: z.string().optional(),
  company: z.string().optional(),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
});

export type CreateProblemInput = z.infer<typeof createProblemSchema>;
export type UpdateProblemInput = z.infer<typeof updateProblemSchema>;
export type BulkUpdateProblemsInput = z.infer<typeof bulkUpdateProblemsSchema>;
export type ListProblemsQuery = z.infer<typeof listProblemsQuerySchema>;
