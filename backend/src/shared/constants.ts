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
export type CommentCategory = (typeof COMMENT_CATEGORIES)[number];

export const REVIEW_STATUSES = ['PENDING', 'COMPLETED', 'SKIPPED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const KNOWLEDGE_NODE_TYPES = [
  'PROBLEM',
  'ALGORITHM',
  'PATTERN',
  'DATA_STRUCTURE',
  'CONCEPT',
  'MISTAKE',
  'MISCONCEPTION',
  'KNOWLEDGE_GAP',
  'LEARNING_INSIGHT',
] as const;
export type KnowledgeNodeType = (typeof KNOWLEDGE_NODE_TYPES)[number];

export const KNOWLEDGE_EDGE_TYPES = [
  'USES_PATTERN',
  'REQUIRES_DS',
  'EXPOSES_MISTAKE',
  'SHARES_CONCEPT',
  'INDICATES_GAP',
  'DEPENDS_ON',
  'REVIEW_IMPROVES',
  'RECURRING_DIFFICULTY',
  'BELONGS_TO_TOPIC',
] as const;
export type KnowledgeEdgeType = (typeof KNOWLEDGE_EDGE_TYPES)[number];

export const GRAPH_ORIGINS = [
  'USER_CONFIRMED',
  'DETERMINISTIC',
  'AI_SUGGESTED',
] as const;
export type GraphOrigin = (typeof GRAPH_ORIGINS)[number];

export const REVIEW_STATES = ['PENDING', 'APPROVED', 'ACCEPTED', 'REJECTED'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

export const INSIGHT_CATEGORIES = [
  'PATTERN',
  'DATA_STRUCTURE',
  'CONCEPT',
  'MISTAKE',
  'MISCONCEPTION',
  'KNOWLEDGE_GAP',
  'STRATEGY',
  'COMPLEXITY',
  'IMPLEMENTATION',
  'IMPROVEMENT',
  'RECOMMENDATION',
] as const;
export type InsightCategory = (typeof INSIGHT_CATEGORIES)[number];

export const AI_SCOPES = [
  'SINGLE_PROBLEM',
  'SELECTED_PROBLEMS',
  'TOPIC',
  'RECENT_COMMENTS',
  'FULL_HISTORY',
  'WEEKLY_REVIEW',
] as const;
export type AIScope = (typeof AI_SCOPES)[number];

export const STATUS_LABELS: Record<ProblemStatus, string> = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  SOLVED: 'Solved',
  NEEDS_REVIEW: 'Needs Review',
  FAILED: 'Failed',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  EASY: 'Easy',
  MEDIUM: 'Medium',
  HARD: 'Hard',
};

export const OUTCOME_LABELS: Record<AttemptOutcome, string> = {
  ACCEPTED: 'AC',
  WRONG_ANSWER: 'WA',
  COULD_NOT_SOLVE: 'CS',
  TIME_LIMIT_EXCEEDED: 'TLE',
  PARTIAL: 'Partial',
};

export const SOLVING_MODE_LABELS: Record<SolvingMode, string> = {
  INDEPENDENT: 'Independent',
  HINT_ASSISTED: 'Hint-assisted',
  EDITORIAL_ASSISTED: 'Editorial-assisted',
  SOLUTION_REVIEW: 'Solution review',
  REATTEMPT: 'Reattempt',
};
