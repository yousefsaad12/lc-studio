import { z } from 'zod';

export const updatePreferenceSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.unknown(),
});
