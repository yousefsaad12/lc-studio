export const BOTTLENECK_MESSAGES = {
  thinking: {
    key: 'thinking_bottleneck',
    title: 'Pattern recognition & approach formulation bottleneck',
    evidence: (avgMin: number, sharePct: number) =>
      `Thinking averaged ${avgMin}m/problem (${sharePct}% of total solve time).`,
    recommendation:
      'Timebox initial exploration to 15-20m. Map constraints to core patterns (prefix sum, sliding window, DP state) before diving into details.',
  },
  debugging: {
    key: 'debug_bottleneck',
    title: 'Heavy debugging / implementation friction',
    evidence: (avgMin: number, sharePct: number) =>
      `Debugging averaged ${avgMin}m/problem (${sharePct}% of total solve time).`,
    recommendation:
      'Trace 2 small edge-case examples by hand (empty, 1 element, duplicates, boundary indices) before hitting Run.',
  },
  multiSubmit: {
    key: 'multi_submit',
    title: 'Multiple submissions before clean pass',
    evidence: (avgSubmits: number, firstSubmitAcRate: number) =>
      `Averaged ${avgSubmits} submissions per attempt (${firstSubmitAcRate}% first-submit AC).`,
    recommendation:
      'Add a 60-second pre-submit checklist: base cases, off-by-one bounds, integer overflow, and negative numbers.',
  },
  independence: {
    key: 'independence_gap',
    title: 'Reliance on hints or editorial',
    evidence: (rate: number, independentCount: number, totalCount: number) =>
      `Only ${rate}% of attempts (${independentCount}/${totalCount}) were solved independently.`,
    recommendation:
      'Re-solve every assisted problem cold in 3-5 days without looking at notes to turn recognition into recall.',
  },
} as const;

export const REVIEW_OUTCOME_LABELS = {
  SOLVED_SOLO: 'Solved solo on revisit',
  SOLVED_ASSISTED: 'Solved with help on revisit',
  STILL_STRUGGLED: 'Still struggled — rescheduled',
} as const;

export const PRACTICE_ACTION_TEXT = {
  fixed: 'Solved cleanly on revisit',
  retryToAc: 'Re-solve to clean AC',
  coldResolve: 'Cold re-solve without hints',
  timedReview: 'Timed review for confidence',
  cleanTopic: 'Solved cleanly this week',
  watchDebug: (min: number) => `watch edge-case debugging (${min}m)`,
  watchThinking: (min: number) => `focus on faster pattern recognition (${min}m think)`,
  watchSubmits: (count: number) => `aim for 1st-submit pass (${count} submits)`,
  drillPreviouslyStruggled: (topics: string) => `Previously struggled — reinforces ${topics}`,
  drillTargetedGap: (topics: string) => `Targeted drill for weekly gap: ${topics}`,
} as const;

export const EXPORT_HEADERS = [
  'ID',
  'LeetCode #',
  'Problem Name',
  'URL',
  'Difficulty',
  'Status',
  'Needs Review',
  'Topics',
  'Attempts',
  'Latest Outcome',
  'Independent?',
  'Total Time (m)',
  'Last Solved',
  'Latest Comment',
] as const;
