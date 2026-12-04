import { z } from 'zod';
import { COMMENT_CATEGORIES } from '../../schemas/enums.js';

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

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
