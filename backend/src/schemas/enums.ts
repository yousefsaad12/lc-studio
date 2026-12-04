export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const PROBLEM_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'SOLVED',
  'NEEDS_REVIEW',
  'FAILED',
] as const;
export type ProblemStatus = (typeof PROBLEM_STATUSES)[number];

export const ATTEMPT_OUTCOMES = [
  'ACCEPTED',
  'WRONG_ANSWER',
  'COULD_NOT_SOLVE',
  'TIME_LIMIT_EXCEEDED',
  'PARTIAL',
] as const;
export type AttemptOutcome = (typeof ATTEMPT_OUTCOMES)[number];

export const SOLVING_MODES = [
  'INDEPENDENT',
  'HINT_ASSISTED',
  'EDITORIAL_ASSISTED',
  'SOLUTION_REVIEW',
  'REATTEMPT',
] as const;
export type SolvingMode = (typeof SOLVING_MODES)[number];

export const COMMENT_CATEGORIES = [
  'GENERAL',
  'APPROACH',
  'MISTAKE',
  'INSIGHT',
  'COMPLEXITY',
  'REVIEW',
] as const;

export const REVIEW_STATUSES = ['PENDING', 'COMPLETED', 'SKIPPED'] as const;
