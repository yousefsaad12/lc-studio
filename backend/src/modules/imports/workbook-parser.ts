import ExcelJS from 'exceljs';
import type { AttemptOutcome, Difficulty, ProblemStatus, SolvingMode } from '../../schemas/enums.js';
import {
  excelSerialToDate,
  extractSlugFromUrl,
  makeImportHash,
  normalizeTopicName,
  parseProblemTitle,
  slugify,
} from '../../lib/slug.js';
import { AppError } from '../../lib/errors.js';

export type WorkbookFormat = 'TRACKING_LOG' | 'ROADMAP_TEMPLATE';

export interface ParsedWorkbookRow {
  rowNumber: number;
  slug: string;
  title: string;
  originalTitle: string | null;
  leetcodeNumber: number | null;
  leetcodeUrl: string | null;
  difficulty: Difficulty;
  status: ProblemStatus;
  needsReview: boolean;
  needsMetadata: boolean;
  topics: string[];
  attempt: {
    outcome: AttemptOutcome;
    solvingMode: SolvingMode;
    solvedIndependently: boolean;
    submitCount: number;
    readingTimeMin: number | null;
    thinkingTimeMin: number | null;
    codingTimeMin: number | null;
    debugTimeMin: number | null;
    totalTimeMin: number | null;
    attemptedAt: string | null;
    importHash: string;
  } | null;
  comment: {
    content: string;
    importHash: string;
  } | null;
  warnings: string[];
}

export interface ParsedWorkbookData {
  filename: string;
  sheets: Array<{ name: string; rowCount: number; detectedFormat: WorkbookFormat | 'UNKNOWN' }>;
  selectedSheet: string;
  detectedFormat: WorkbookFormat;
  duplicateInFileCount: number;
  warningCount: number;
  errors: Array<{ rowNumber: number; message: string }>;
  rows: ParsedWorkbookRow[];
  uniqueSlugs: string[];
}

function extractValueText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray((v as { richText: Array<{ text?: string }> }).richText)) {
      return (v as { richText: Array<{ text?: string }> }).richText
        .map((r) => r.text ?? '')
        .join('')
        .trim();
    }
    if ('text' in v) {
      return extractValueText((v as { text: unknown }).text);
    }
    if (
      'result' in v &&
      (v as { result: unknown }).result !== undefined &&
      (v as { result: unknown }).result !== null
    ) {
      const res = (v as { result: unknown }).result;
      if (typeof res === 'object' && res !== null && 'error' in res) return '';
      return extractValueText(res);
    }
  }
  return '';
}

function getCellText(cell: ExcelJS.Cell): string {
  return extractValueText(cell.value);
}

function getCellNumber(cell: ExcelJS.Cell): number | null {
  const v = cell.value;
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  if (typeof v === 'object' && 'result' in v && typeof v.result === 'number') {
    return Math.round(v.result);
  }
  const n = Number(getCellText(cell));
  return Number.isFinite(n) ? Math.round(n) : null;
}

function getCellHyperlink(cell: ExcelJS.Cell): string | null {
  if (cell.hyperlink && typeof cell.hyperlink === 'string') {
    return cell.hyperlink.trim();
  }
  const v = cell.value;
  if (v && typeof v === 'object') {
    if ('hyperlink' in v && typeof v.hyperlink === 'string') {
      return v.hyperlink.trim();
    }
    if ('formula' in v && typeof v.formula === 'string') {
      const m = v.formula.match(/HYPERLINK\s*\(\s*"([^"]+)"/i);
      if (m) return m[1].trim();
    }
  }
  return null;
}

function normalizeDifficulty(raw: string, warnings: string[]): Difficulty {
  const v = raw.trim().toLowerCase();
  if (v === 'easy') return 'EASY';
  if (v === 'hard') return 'HARD';
  if (v === 'medium') return 'MEDIUM';
  if (v === 'meduim') {
    warnings.push('Normalized difficulty typo "Meduim" -> MEDIUM');
    return 'MEDIUM';
  }
  if (v) warnings.push(`Unknown difficulty "${raw}", defaulted to MEDIUM`);
  return 'MEDIUM';
}

function detectSheetFormat(sheet: ExcelJS.Worksheet): WorkbookFormat | 'UNKNOWN' {
  const row1 = sheet.getRow(1);
  const headers: string[] = [];
  row1.eachCell((cell) => {
    headers.push(getCellText(cell).toLowerCase());
  });
  const joined = headers.join(' | ');
  if (joined.includes('problem name') && joined.includes('submit count')) {
    return 'TRACKING_LOG';
  }
  if (joined.includes('difficulty') && joined.includes('problem') && joined.includes('solved?')) {
    return 'ROADMAP_TEMPLATE';
  }
  return 'UNKNOWN';
}

function parseTrackingLogSheet(
  sheet: ExcelJS.Worksheet,
  filename: string
): { rows: ParsedWorkbookRow[]; errors: Array<{ rowNumber: number; message: string }> } {
  const rows: ParsedWorkbookRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const rawName = getCellText(row.getCell(1));
    const rawStatus = getCellText(row.getCell(2)).toUpperCase();
    const rawDifficulty = getCellText(row.getCell(9));

    if (rawName.toLowerCase().startsWith('ac averages')) continue;
    if (!rawName && !rawStatus) continue;

    const warnings: string[] = [];
    const hyperlink = getCellHyperlink(row.getCell(1));
    const parsedTitle = parseProblemTitle(rawName);
    const leetcodeUrl = hyperlink ?? parsedTitle.extractedUrl;

    let needsMetadata = false;
    let title = parsedTitle.title;
    if (!title) {
      needsMetadata = true;
      title = `Untitled Problem (Row ${r})`;
      warnings.push(`Row ${r} has no Problem Name in source workbook; preserved as "${title}"`);
    }

    const urlSlug = extractSlugFromUrl(leetcodeUrl);
    const slug = needsMetadata
      ? `untitled-row-${r}`
      : urlSlug ?? slugify(title) ?? `problem-row-${r}`;

    const difficulty = normalizeDifficulty(rawDifficulty, warnings);

    let outcome: AttemptOutcome = 'ACCEPTED';
    if (rawStatus === 'AC') outcome = 'ACCEPTED';
    else if (rawStatus === 'WA') outcome = 'WRONG_ANSWER';
    else if (rawStatus === 'CS') outcome = 'COULD_NOT_SOLVE';
    else if (rawStatus === 'TLE') outcome = 'TIME_LIMIT_EXCEEDED';
    else {
      warnings.push(`Unrecognized status "${rawStatus}", treated as PARTIAL`);
      outcome = 'PARTIAL';
    }

    const byYourselfRaw = getCellText(row.getCell(10)).toUpperCase();
    const solvedIndependently = byYourselfRaw === 'YES';
    const solvingMode: SolvingMode = solvedIndependently ? 'INDEPENDENT' : 'EDITORIAL_ASSISTED';

    const tryAgainRaw = getCellText(row.getCell(12)).toLowerCase();
    const needsReview = tryAgainRaw === 'revisit';

    let status: ProblemStatus = 'SOLVED';
    if (needsReview) status = 'NEEDS_REVIEW';
    else if (outcome === 'ACCEPTED') status = 'SOLVED';
    else if (outcome === 'WRONG_ANSWER' || outcome === 'COULD_NOT_SOLVE') status = 'FAILED';
    else status = 'IN_PROGRESS';

    const submitCount = getCellNumber(row.getCell(3)) ?? 1;
    const readingTimeMin = getCellNumber(row.getCell(4));
    const thinkingTimeMin = getCellNumber(row.getCell(5));
    const codingTimeMin = getCellNumber(row.getCell(6));
    const debugTimeMin = getCellNumber(row.getCell(7));
    const totalTimeMin =
      getCellNumber(row.getCell(8)) ??
      (readingTimeMin !== null ||
      thinkingTimeMin !== null ||
      codingTimeMin !== null ||
      debugTimeMin !== null
        ? (readingTimeMin ?? 0) +
          (thinkingTimeMin ?? 0) +
          (codingTimeMin ?? 0) +
          (debugTimeMin ?? 0)
        : null);

    const rawCategory = getCellText(row.getCell(11));
    const topics = Array.from(
      new Set(
        rawCategory
          .split(',')
          .map((t) => normalizeTopicName(t))
          .filter(Boolean)
      )
    );

    const solvedDate = excelSerialToDate(row.getCell(13).value);
    const commentText = getCellText(row.getCell(14));

    const attemptHash = makeImportHash([
      'attempt',
      filename,
      sheet.name,
      r,
      slug,
      outcome,
      submitCount,
      totalTimeMin,
      solvedDate?.toISOString() ?? '',
    ]);

    const commentHash = commentText
      ? makeImportHash(['comment', filename, sheet.name, r, slug, commentText])
      : null;

    rows.push({
      rowNumber: r,
      slug,
      title,
      originalTitle: rawName || null,
      leetcodeNumber: parsedTitle.leetcodeNumber,
      leetcodeUrl,
      difficulty,
      status,
      needsReview,
      needsMetadata,
      topics,
      attempt: {
        outcome,
        solvingMode,
        solvedIndependently,
        submitCount,
        readingTimeMin,
        thinkingTimeMin,
        codingTimeMin,
        debugTimeMin,
        totalTimeMin,
        attemptedAt: solvedDate ? solvedDate.toISOString() : null,
        importHash: attemptHash,
      },
      comment: commentText && commentHash ? { content: commentText, importHash: commentHash } : null,
      warnings,
    });
  }

  return { rows, errors };
}

function parseRoadmapTemplateSheet(
  sheet: ExcelJS.Worksheet
): { rows: ParsedWorkbookRow[]; errors: Array<{ rowNumber: number; message: string }> } {
  const rows: ParsedWorkbookRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];
  let currentTopic: string | null = null;

  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const rawDiff = getCellText(row.getCell(2));
    const rawProb = getCellText(row.getCell(3));

    if (!rawProb) continue;
    if (!rawDiff) {
      currentTopic = normalizeTopicName(rawProb);
      continue;
    }

    const warnings: string[] = [];
    const leetcodeUrl = getCellHyperlink(row.getCell(4)) ?? getCellHyperlink(row.getCell(3));
    const parsedTitle = parseProblemTitle(rawProb);
    const urlSlug = extractSlugFromUrl(leetcodeUrl);
    const slug = urlSlug ?? slugify(parsedTitle.title);
    const difficulty = normalizeDifficulty(rawDiff, warnings);
    const solvedText = getCellText(row.getCell(5)).toLowerCase();
    const isSolved = solvedText === 'true' || solvedText === 'yes' || solvedText === '1';

    rows.push({
      rowNumber: r,
      slug,
      title: parsedTitle.title,
      originalTitle: rawProb,
      leetcodeNumber: parsedTitle.leetcodeNumber,
      leetcodeUrl,
      difficulty,
      status: isSolved ? 'SOLVED' : 'NOT_STARTED',
      needsReview: false,
      needsMetadata: false,
      topics: currentTopic ? [currentTopic] : [],
      attempt: null,
      comment: null,
      warnings,
    });
  }

  return { rows, errors };
}

export async function parseWorkbookBuffer(
  buffer: ArrayBuffer | Buffer,
  filename: string,
  requestedSheet?: string
): Promise<ParsedWorkbookData> {
  const workbook = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await workbook.xlsx.load(buffer as any);

  const sheets = workbook.worksheets.map((ws) => ({
    name: ws.name,
    rowCount: ws.rowCount,
    detectedFormat: detectSheetFormat(ws),
  }));

  const targetSheet =
    (requestedSheet ? workbook.getWorksheet(requestedSheet) : undefined) ??
    workbook.worksheets.find((ws) => detectSheetFormat(ws) === 'TRACKING_LOG') ??
    workbook.worksheets.find((ws) => detectSheetFormat(ws) !== 'UNKNOWN') ??
    workbook.worksheets[0];

  if (!targetSheet) {
    throw new AppError(400, 'EMPTY_WORKBOOK', 'No worksheets found in workbook');
  }

  const detectedFormat = detectSheetFormat(targetSheet);
  if (detectedFormat === 'UNKNOWN') {
    throw new AppError(
      400,
      'UNSUPPORTED_WORKBOOK',
      `Could not detect a supported column layout in sheet "${targetSheet.name}"`
    );
  }

  const parsed =
    detectedFormat === 'TRACKING_LOG'
      ? parseTrackingLogSheet(targetSheet, filename)
      : parseRoadmapTemplateSheet(targetSheet);

  const seen = new Map<string, number>();
  let duplicateInFileCount = 0;
  for (const row of parsed.rows) {
    if (seen.has(row.slug)) {
      duplicateInFileCount++;
      row.warnings.push(`Duplicate slug "${row.slug}" in file (first seen at row ${seen.get(row.slug)})`);
    } else {
      seen.set(row.slug, row.rowNumber);
    }
  }

  const warningCount = parsed.rows.reduce((sum, r) => sum + r.warnings.length, 0);

  return {
    filename,
    sheets,
    selectedSheet: targetSheet.name,
    detectedFormat,
    duplicateInFileCount,
    warningCount,
    errors: parsed.errors,
    rows: parsed.rows,
    uniqueSlugs: Array.from(seen.keys()),
  };
}
