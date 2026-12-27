import { z } from 'zod';

export const listCompanyProblemsQuerySchema = z.object({
  search: z.string().optional(),
  difficulty: z.string().optional(),
  status: z.string().optional(),
  topic: z.string().optional(),
  needsReview: z.string().optional(),
  independent: z.string().optional(),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
});

export const importCompanyCsvSchema = z.object({
  companyName: z.string().trim().min(1).max(80).optional(),
  bundled: z.boolean().optional(),
});

export type ListCompanyProblemsQuery = z.infer<typeof listCompanyProblemsQuerySchema>;
export type ImportCompanyCsvInput = z.infer<typeof importCompanyCsvSchema>;
