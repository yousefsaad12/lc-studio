import { z } from "zod";
import { REVIEW_STATUSES } from "../../schemas/enums.js";

export const createReviewSchema = z.object({
  problemId: z.number().int().positive(),
  scheduledFor: z.string().datetime().nullable().optional(),
  status: z.enum(REVIEW_STATUSES).default("PENDING"),
  outcome: z.string().max(500).nullable().optional(),
  confidenceBefore: z.number().int().min(1).max(5).nullable().optional(),
  confidenceAfter: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const scheduleReviewSchema = z.object({
  problemId: z.number().int().positive(),
  mode: z.enum(["manual", "smart"]).optional(),
  days: z.number().int().min(0).max(365).optional(),
  scheduledFor: z.string().nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const scheduleAllReviewsSchema = z.object({
  maxPerDay: z.number().int().min(1).max(10).default(2),
});

export const completeReviewSchema = z.object({
  problemId: z.number().int().positive(),
  result: z.enum(["SOLVED_SOLO", "SOLVED_ASSISTED", "STILL_STRUGGLED"]),
  rescheduleDays: z.number().int().min(0).max(365).optional(),
  confidenceAfter: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const dismissReviewSchema = z.object({
  problemId: z.coerce.number().int().positive(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ScheduleReviewInput = z.infer<typeof scheduleReviewSchema>;
export type CompleteReviewInput = z.infer<typeof completeReviewSchema>;
