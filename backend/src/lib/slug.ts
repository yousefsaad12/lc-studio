import crypto from 'node:crypto';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

export function extractSlugFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : null;
}

/** LeetCode or NeetCode problem URLs, used for company CSV matching. */
export function extractAnyProblemSlugFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const leetcode = extractSlugFromUrl(url);
  if (leetcode) return leetcode;
  const match = url.match(/(?:neetcode\.io|leetcode\.cn)\/(?:problems|problems-cn)\/([a-z0-9-]+)/i)
    ?? url.match(/\/problems\/([a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : null;
}

/** Case-insensitive title key with punctuation and spaces stripped. */
export function normalizeTitleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function titleFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function parseProblemTitle(raw: string): {
  leetcodeNumber: number | null;
  title: string;
  extractedUrl: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { leetcodeNumber: null, title: '', extractedUrl: null };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const slug = extractSlugFromUrl(trimmed);
    return {
      leetcodeNumber: null,
      title: slug ? titleFromSlug(slug) : trimmed,
      extractedUrl: trimmed,
    };
  }

  const numMatch = trimmed.match(/^(\d+)\.\s*(.+)$/);
  if (numMatch) {
    return {
      leetcodeNumber: Number.parseInt(numMatch[1], 10),
      title: numMatch[2].trim(),
      extractedUrl: null,
    };
  }

  return { leetcodeNumber: null, title: trimmed, extractedUrl: null };
}

export function excelSerialToDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 20000) {
    // Excel epoch: Dec 30, 1899
    const ms = Math.round((value - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string') {
    const num = Number(value);
    if (!Number.isNaN(num) && num > 20000) {
      const ms = Math.round((num - 25569) * 86400 * 1000);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function makeImportHash(parts: Array<string | number | null | undefined>): string {
  return crypto
    .createHash('sha256')
    .update(parts.map((p) => String(p ?? '')).join('|'))
    .digest('hex')
    .slice(0, 32);
}

const TOPIC_NORMALIZATION: Record<string, string> = {
  linkedlist: 'Linked List',
  'linked list': 'Linked List',
  'two pointer': 'Two Pointers',
  'two pointers': 'Two Pointers',
  array: 'Arrays & Hashing',
  arrays: 'Arrays & Hashing',
  'arrays & hashing': 'Arrays & Hashing',
  hashing: 'Arrays & Hashing',
  mapping: 'Arrays & Hashing',
  'prefix sum': 'Arrays & Hashing',
  sorting: 'Arrays & Hashing',
  string: 'Arrays & Hashing',
  'brute force': 'Arrays & Hashing',
  dp: '1-D Dynamic Programming',
  'dynamic programming': '1-D Dynamic Programming',
  '1-d dynamic programming': '1-D Dynamic Programming',
  '2-d dynamic programming': '2-D Dynamic Programming',
  'binary tree': 'Trees',
  trees: 'Trees',
  'binary search': 'Binary Search',
  'sliding window': 'Sliding Window',
  heap: 'Heap / Priority Queue',
  'heap / priority queue': 'Heap / Priority Queue',
  greedy: 'Greedy',
  math: 'Math & Geometry',
  'math & geometry': 'Math & Geometry',
  stack: 'Stack',
  backtracking: 'Backtracking',
  tries: 'Tries',
  graphs: 'Graphs',
  'advanced graphs': 'Advanced Graphs',
  intervals: 'Intervals',
  'bit manipulation': 'Bit Manipulation',
};

export function normalizeTopicName(raw: string): string {
  const trimmed = raw.trim();
  const key = trimmed.toLowerCase();
  return TOPIC_NORMALIZATION[key] ?? trimmed;
}
