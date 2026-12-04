export interface WeeklyProblemRecord {
  id: number;
  leetcodeNumber: number | null;
  title: string;
  difficulty: string;
  status: string;
  needsReview: boolean;
  confidence: number | null;
  nextReviewAt: Date | null;
  lastSolvedAt: Date | null;
  topics: Array<{ topic: { id: number; name: string; slug: string } }>;
  comments: Array<{ id: number; problemId: number; category: string; content: string; createdAt: Date }>;
}

export interface WeekAttemptRecord {
  problemId: number;
  attemptedAt: Date | null;
  outcome: string;
  solvedIndependently: boolean;
  usedHints: boolean;
  usedEditorial: boolean;
  submitCount: number;
  readingTimeMin: number | null;
  thinkingTimeMin: number | null;
  codingTimeMin: number | null;
  debugTimeMin: number | null;
  totalTimeMin: number | null;
  confidence: number | null;
  problem: WeeklyProblemRecord;
}

export interface TimePhaseStat {
  phase: string;
  avgMin: number;
  totalMin: number;
  sharePct: number;
}
