import { MISTAKE_PATTERNS, NOTE_HEADING_MATCHERS, type NoteSectionKey } from '../../config/patterns.js';

export interface ParsedNoteSections {
  idea: string | null;
  keyFormula: string | null;
  whereITripped: string[];
  remember: string[];
}

export function parseStructuredNote(content: string, category: string): ParsedNoteSections {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let current: NoteSectionKey = 'none';

  const ideaLines: string[] = [];
  const formulaLines: string[] = [];
  const trippedLines: string[] = [];
  const rememberLines: string[] = [];

  const pushToSection = (sec: NoteSectionKey, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (sec === 'idea') ideaLines.push(trimmed);
    else if (sec === 'formula') formulaLines.push(trimmed);
    else if (sec === 'tripped') trippedLines.push(trimmed.replace(/^[-*•]\s*/, ''));
    else if (sec === 'remember') rememberLines.push(trimmed.replace(/^[-*•]\s*/, ''));
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    let matchedHeading = false;
    for (const h of NOTE_HEADING_MATCHERS) {
      const m = line.match(h.regex);
      if (m) {
        current = h.key;
        if (m[1]?.trim()) pushToSection(current, m[1]);
        matchedHeading = true;
        break;
      }
    }
    if (!matchedHeading) pushToSection(current, line);
  }

  const cleanedRaw = content.trim();
  if (
    trippedLines.length === 0 &&
    rememberLines.length === 0 &&
    ideaLines.length === 0 &&
    cleanedRaw.length >= 8
  ) {
    if (category === 'MISTAKE') trippedLines.push(cleanedRaw);
    else if (category === 'INSIGHT' || category === 'REVIEW') rememberLines.push(cleanedRaw);
    else if (category === 'APPROACH') ideaLines.push(cleanedRaw);
  }

  return {
    idea: ideaLines.length > 0 ? ideaLines.join(' ') : null,
    keyFormula: formulaLines.length > 0 ? formulaLines.join('\n') : null,
    whereITripped: trippedLines,
    remember: rememberLines,
  };
}

export interface CommentEvidenceSource {
  id: number;
  problemId: number;
  content: string;
  problemTitle: string;
  leetcodeNumber: number | null;
}

export function extractMistakeSignals(comments: CommentEvidenceSource[], maxEvidence = 5) {
  return MISTAKE_PATTERNS.map((mp) => {
    const matched = comments.filter((c) => mp.regex.test(c.content));
    return {
      key: mp.key,
      label: mp.label,
      tip: mp.tip,
      count: matched.length,
      evidence: matched.slice(0, maxEvidence).map((c) => ({
        commentId: c.id,
        problemId: c.problemId,
        problemTitle: c.problemTitle,
        leetcodeNumber: c.leetcodeNumber,
        excerpt: c.content.slice(0, 140),
      })),
    };
  })
    .filter((m) => m.count > 0)
    .sort((a, b) => b.count - a.count);
}
