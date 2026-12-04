export type NoteSectionKey = 'none' | 'idea' | 'formula' | 'tripped' | 'remember' | 'other';

export interface MistakePatternRule {
  key: string;
  label: string;
  tip: string;
  regex: RegExp;
}

export const NOTE_HEADING_MATCHERS: Array<{ key: NoteSectionKey; regex: RegExp }> = [
  { key: 'idea', regex: /^(?:idea|approach|intuition)\s*:\s*(.*)$/i },
  { key: 'formula', regex: /^(?:key formula|formula|recurrence|query(?:\s*\([^)]*\))?)\s*:\s*(.*)$/i },
  { key: 'tripped', regex: /^(?:where i tripped|mistakes?|pitfalls?|why i failed|gotchas?)\s*:\s*(.*)$/i },
  { key: 'remember', regex: /^(?:remember|takeaways?|lessons?|key rules?|notes?)\s*:\s*(.*)$/i },
  { key: 'other', regex: /^(?:steps?|build(?:\s*\/\s*steps?)?|example|time|space|complexity)\s*:\s*(.*)$/i },
];

export const MISTAKE_PATTERNS: MistakePatternRule[] = [
  {
    key: 'rushing',
    label: 'Rushing / skipping problem constraints',
    tip: 'Spend 2-3 minutes reading constraints, input bounds, and negative/empty cases before designing.',
    regex: /rush|constrain|read.*problem|not understand the text/i,
  },
  {
    key: 'overcomplicating',
    label: 'Overcomplicating the approach',
    tip: 'Write down the simplest brute-force invariant first, then optimize only the bottleneck.',
    regex: /complicat|simpler|3d way/i,
  },
  {
    key: 'optimal_gap',
    label: 'Suboptimal complexity / brute force first',
    tip: 'Map input size n to target Big-O before coding (e.g. n <= 10^5 implies O(n) or O(n log n)).',
    regex: /optimal|time complax|time complex|exceeds the time|tle|brute/i,
  },
  {
    key: 'implementation_gap',
    label: 'Understood idea but struggled to code it',
    tip: 'Write concise pseudocode with exact loop bounds and invariants before typing code.',
    regex: /struggle to wirte|struggle to write|not how to coded|can not code|equal sign|earse|off by one|edge case|index/i,
  },
  {
    key: 'dp_state',
    label: 'DP state / transition definition difficulty',
    tip: 'Explicitly define dp[i] in one English sentence, list base cases, and verify transition order.',
    regex: /dp function|definition for the problem|max hight|subarray sum divisible|state|transition|cooldown/i,
  },
];
