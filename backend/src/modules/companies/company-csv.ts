export interface CompanyCsvRow {
  rowNumber: number;
  leetcodeNumber: number | null;
  url: string | null;
  title: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  acceptance: number | null;
  frequency: number | null;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

function parsePercent(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/%/g, '').trim();
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseDifficulty(raw: string | undefined): 'EASY' | 'MEDIUM' | 'HARD' {
  const v = (raw ?? '').trim().toUpperCase();
  if (v === 'EASY' || v === 'MEDIUM' || v === 'HARD') return v;
  return 'MEDIUM';
}

function headerIndex(headers: string[], aliases: string[]): number {
  const normalized = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ''));
  for (const alias of aliases) {
    const idx = normalized.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseCompanyCsv(text: string): {
  rows: CompanyCsvRow[];
  errors: Array<{ rowNumber: number; message: string }>;
} {
  const stripped = text.replace(/^\uFEFF/, '');
  const lines = stripped.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const errors: Array<{ rowNumber: number; message: string }> = [];
  if (lines.length === 0) {
    return { rows: [], errors: [{ rowNumber: 0, message: 'CSV is empty' }] };
  }

  const headers = parseCsvLine(lines[0]);
  const idIdx = headerIndex(headers, ['id', 'leetcodeid', 'number']);
  const urlIdx = headerIndex(headers, ['url', 'leetcodeurl', 'link']);
  const titleIdx = headerIndex(headers, ['title', 'problem', 'name']);
  const diffIdx = headerIndex(headers, ['difficulty', 'level']);
  const accIdx = headerIndex(headers, ['acceptance', 'acceptance%', 'acceptancerate']);
  const freqIdx = headerIndex(headers, ['frequency', 'frequency%', 'freq']);

  if (titleIdx === -1 && urlIdx === -1) {
    return {
      rows: [],
      errors: [{ rowNumber: 1, message: 'CSV must include a Title or URL column' }],
    };
  }

  const rows: CompanyCsvRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const title = titleIdx >= 0 ? (cells[titleIdx] ?? '').trim() : '';
    const url = urlIdx >= 0 ? (cells[urlIdx] ?? '').trim() : '';
    if (!title && !url) {
      errors.push({ rowNumber: i + 1, message: 'Row is missing Title and URL' });
      continue;
    }

    const idRaw = idIdx >= 0 ? (cells[idIdx] ?? '').trim() : '';
    const leetcodeNumber = idRaw && /^\d+$/.test(idRaw) ? Number.parseInt(idRaw, 10) : null;

    rows.push({
      rowNumber: i + 1,
      leetcodeNumber,
      url: url || null,
      title: title || url,
      difficulty: parseDifficulty(diffIdx >= 0 ? cells[diffIdx] : undefined),
      acceptance: parsePercent(accIdx >= 0 ? cells[accIdx] : undefined),
      frequency: parsePercent(freqIdx >= 0 ? cells[freqIdx] : undefined),
    });
  }

  return { rows, errors };
}
