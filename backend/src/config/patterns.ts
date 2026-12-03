import type { KnowledgeEdgeType, KnowledgeNodeType } from '../schemas/index.js';

export type NoteSectionKey = 'none' | 'idea' | 'formula' | 'tripped' | 'remember' | 'other';

export interface MistakePatternRule {
  key: string;
  label: string;
  tip: string;
  regex: RegExp;
}

export interface GraphSignalRule {
  key: string;
  type: KnowledgeNodeType;
  relationType: KnowledgeEdgeType;
  label: string;
  description: string;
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

export const GRAPH_SIGNAL_RULES: GraphSignalRule[] = [
  {
    key: 'mistake:rushing-constraints',
    type: 'MISTAKE',
    relationType: 'EXPOSES_MISTAKE',
    label: 'Rushing / Skipping Constraints',
    description: 'Jumping into coding too quickly without validating constraints or reading the problem statement carefully.',
    regex: /rush|constrain|read.*problem|not reading|not understand the text|validate my answer/i,
  },
  {
    key: 'mistake:overcomplicating',
    type: 'MISTAKE',
    relationType: 'EXPOSES_MISTAKE',
    label: 'Overcomplicating the Approach',
    description: 'Making the formulation more complex than necessary when a simpler reduction exists.',
    regex: /complicat|simpler|3d way/i,
  },
  {
    key: 'mistake:suboptimal-complexity',
    type: 'MISTAKE',
    relationType: 'EXPOSES_MISTAKE',
    label: 'Suboptimal Complexity / TLE',
    description: 'Finding a working approach that is not optimal in time/space complexity or exceeds time limits.',
    regex: /optimal|time complax|exceeds the time|brute|not yield correct|wrong way/i,
  },
  {
    key: 'mistake:implementation-gap',
    type: 'MISTAKE',
    relationType: 'EXPOSES_MISTAKE',
    label: 'Idea-to-Code Translation Gap',
    description: 'Understanding the core idea conceptually but struggling with exact implementation details or edge boundaries.',
    regex: /struggle to wirte|not how to coded|can not code|equal sign|earse|runtime error|memory error/i,
  },
  {
    key: 'mistake:dp-math-formulation',
    type: 'KNOWLEDGE_GAP',
    relationType: 'INDICATES_GAP',
    label: 'State / Invariant Formulation',
    description: 'Difficulty formulating the exact DP recurrence, mathematical invariant, or key insight.',
    regex: /dp function|definition for the problem|max hight|remainders mod k|did not come up with the idea|did not understand/i,
  },
  {
    key: 'mistake:focus-mindset',
    type: 'MISCONCEPTION',
    relationType: 'EXPOSES_MISTAKE',
    label: 'Focus / Mindset Slip',
    description: 'Not in the right headspace or rushing due to impatience during the attempt.',
    regex: /good mood|bad behavior|not behave in good way/i,
  },
  {
    key: 'pattern:prefix-sum',
    type: 'PATTERN',
    relationType: 'USES_PATTERN',
    label: 'Prefix Sum',
    description: 'Precomputing cumulative sums or parity/remainder counts for O(1) range queries.',
    regex: /prefix\s*sum|two-pass|subarray sum|minimum sum.*maximum sum/i,
  },
  {
    key: 'pattern:two-pointers',
    type: 'PATTERN',
    relationType: 'USES_PATTERN',
    label: 'Two Pointers',
    description: 'Advancing left/right pointers inward or across sequences in O(n).',
    regex: /two[- ]pointer|left\s*&\s*right|pointers inward|start and end/i,
  },
  {
    key: 'ds:hash-map',
    type: 'DATA_STRUCTURE',
    relationType: 'REQUIRES_DS',
    label: 'Hash Map / Frequency',
    description: 'Using hash maps for O(1) lookup, bidirectional mapping, or frequency counting.',
    regex: /hash\s*map|frequency map|bidirectional mapping|one-to-one character mapping/i,
  },
  {
    key: 'pattern:greedy-simulation',
    type: 'PATTERN',
    relationType: 'USES_PATTERN',
    label: 'Greedy / Simulation',
    description: 'Making locally optimal choices or simulating state step-by-step.',
    regex: /greedy|simulate|right to left|max height|lead|pick or leave/i,
  },
  {
    key: 'concept:dp-state',
    type: 'CONCEPT',
    relationType: 'SHARES_CONCEPT',
    label: 'Dynamic Programming State',
    description: 'Defining subproblem states, pick/leave transitions, or dimension reductions.',
    regex: /\bdp\b|pick or leave|1d way|mininum total hight/i,
  },
  {
    key: 'concept:modulo-math',
    type: 'CONCEPT',
    relationType: 'SHARES_CONCEPT',
    label: 'Modulo & Parity Math',
    description: 'Tracking remainders mod k or even/odd parity invariants.',
    regex: /modulo|remainder|parity|even\/odd|divisible/i,
  },
  {
    key: 'insight:confident-solve',
    type: 'LEARNING_INSIGHT',
    relationType: 'REVIEW_IMPROVES',
    label: 'Clear / Confident Understanding',
    description: 'Problems where comments reflect straightforward recognition and clean execution.',
    regex: /\beasy\b|easy idea|not that hard|simple greedy|efficient o\(n\)/i,
  },
  {
    key: 'insight:follow-up',
    type: 'LEARNING_INSIGHT',
    relationType: 'INDICATES_GAP',
    label: 'Follow-Up Optimization Needed',
    description: 'Solved base version, but follow-up or optimal invariant still needs deeper thought.',
    regex: /follow up|think about it again|think about it correct way|keep in mind/i,
  },
];
