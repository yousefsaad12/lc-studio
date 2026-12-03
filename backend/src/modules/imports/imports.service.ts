import ExcelJS from 'exceljs';
import { prisma } from '../../db/index.js';
import type { AttemptOutcome, Difficulty, ProblemStatus, SolvingMode } from '../../shared/index.js';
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

export interface WorkbookPreviewResult {
  filename: string;
  sheets: Array<{ name: string; rowCount: number; detectedFormat: WorkbookFormat | 'UNKNOWN' }>;
  selectedSheet: string;
  detectedFormat: WorkbookFormat;
  totalParsed: number;
  duplicateInFileCount: number;
  existingMatchCount: number;
  warningCount: number;
  errors: Array<{ rowNumber: number; message: string }>;
  rows: ParsedWorkbookRow[];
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
    if ('result' in v && (v as { result: unknown }).result !== undefined && (v as { result: unknown }).result !== null) {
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
    // Skip blank template rows (no name and no status)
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
    if (needsReview) {
      status = 'NEEDS_REVIEW';
    } else if (outcome === 'ACCEPTED') {
      status = 'SOLVED';
    } else if (outcome === 'WRONG_ANSWER' || outcome === 'COULD_NOT_SOLVE') {
      status = 'FAILED';
    } else {
      status = 'IN_PROGRESS';
    }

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

export async function previewWorkbook(
  buffer: ArrayBuffer | Buffer,
  filename: string,
  requestedSheet?: string
): Promise<WorkbookPreviewResult> {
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

  // Detect duplicates within file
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

  // Check existing matches in DB
  const existing = await prisma.problem.findMany({
    where: { slug: { in: Array.from(seen.keys()) } },
    select: { slug: true },
  });
  const existingSet = new Set(existing.map((e) => e.slug));

  const warningCount = parsed.rows.reduce((sum, r) => sum + r.warnings.length, 0);

  return {
    filename,
    sheets,
    selectedSheet: targetSheet.name,
    detectedFormat,
    totalParsed: parsed.rows.length,
    duplicateInFileCount,
    existingMatchCount: existingSet.size,
    warningCount,
    errors: parsed.errors,
    rows: parsed.rows,
  };
}

export async function commitWorkbookImport(
  buffer: ArrayBuffer | Buffer,
  filename: string,
  requestedSheet?: string
) {
  const preview = await previewWorkbook(buffer, filename, requestedSheet);

  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  // Deduplicate rows by slug within a single file, merging topics
  const mergedMap = new Map<string, ParsedWorkbookRow>();
  for (const row of preview.rows) {
    const existing = mergedMap.get(row.slug);
    if (existing) {
      existing.topics = Array.from(new Set([...existing.topics, ...row.topics]));
      skippedCount++;
    } else {
      mergedMap.set(row.slug, { ...row, topics: [...row.topics] });
    }
  }

  const uniqueRows = Array.from(mergedMap.values());

  const batch = await prisma.$transaction(async (tx) => {
    // Pre-upsert all topics
    const allTopicNames = Array.from(new Set(uniqueRows.flatMap((r) => r.topics)));
    const topicIdByName = new Map<string, number>();
    for (const name of allTopicNames) {
      const tSlug = slugify(name);
      const topic = await tx.topic.upsert({
        where: { slug: tSlug },
        update: {},
        create: { name, slug: tSlug, category: 'TOPIC' },
      });
      topicIdByName.set(name, topic.id);
    }

    for (const row of uniqueRows) {
      const existingProblem = await tx.problem.findUnique({
        where: { slug: row.slug },
      });

      let problemId: number;

      if (!existingProblem) {
        const created = await tx.problem.create({
          data: {
            slug: row.slug,
            title: row.title,
            originalTitle: row.originalTitle,
            leetcodeNumber: row.leetcodeNumber,
            leetcodeUrl: row.leetcodeUrl,
            difficulty: row.difficulty,
            status: row.status,
            needsReview: row.needsReview,
            needsMetadata: row.needsMetadata,
            lastAttemptedAt: row.attempt?.attemptedAt ? new Date(row.attempt.attemptedAt) : null,
            lastSolvedAt:
              row.attempt?.outcome === 'ACCEPTED' && row.attempt.attemptedAt
                ? new Date(row.attempt.attemptedAt)
                : null,
            sourceWorkbook: filename,
            sourceSheet: preview.selectedSheet,
            sourceRow: row.rowNumber,
          },
        });
        problemId = created.id;
        createdCount++;
      } else {
        // Idempotent non-destructive merge: only fill missing metadata, never overwrite user edits
        const patch: Record<string, unknown> = {};
        if (!existingProblem.leetcodeUrl && row.leetcodeUrl) patch.leetcodeUrl = row.leetcodeUrl;
        if (!existingProblem.leetcodeNumber && row.leetcodeNumber) {
          patch.leetcodeNumber = row.leetcodeNumber;
        }
        if (Object.keys(patch).length > 0) {
          await tx.problem.update({ where: { id: existingProblem.id }, data: patch });
          updatedCount++;
        } else {
          skippedCount++;
        }
        problemId = existingProblem.id;
      }

      // Connect topics idempotently
      for (const tName of row.topics) {
        const topicId = topicIdByName.get(tName);
        if (!topicId) continue;
        await tx.problemTopic.upsert({
          where: { problemId_topicId: { problemId, topicId } },
          update: {},
          create: { problemId, topicId },
        });
      }

      // Idempotent Attempt creation
      let attemptId: number | null = null;
      if (row.attempt) {
        const existingAttempt = await tx.attempt.findUnique({
          where: { importHash: row.attempt.importHash },
        });
        if (!existingAttempt) {
          const createdAttempt = await tx.attempt.create({
            data: {
              problemId,
              attemptedAt: row.attempt.attemptedAt ? new Date(row.attempt.attemptedAt) : null,
              outcome: row.attempt.outcome,
              solvingMode: row.attempt.solvingMode,
              solvedIndependently: row.attempt.solvedIndependently,
              usedHints: false,
              usedEditorial: !row.attempt.solvedIndependently,
              submitCount: row.attempt.submitCount,
              readingTimeMin: row.attempt.readingTimeMin,
              thinkingTimeMin: row.attempt.thinkingTimeMin,
              codingTimeMin: row.attempt.codingTimeMin,
              debugTimeMin: row.attempt.debugTimeMin,
              totalTimeMin: row.attempt.totalTimeMin,
              importHash: row.attempt.importHash,
            },
          });
          attemptId = createdAttempt.id;
        } else {
          attemptId = existingAttempt.id;
        }
      }

      // Idempotent Comment creation
      if (row.comment) {
        const existingComment = await tx.comment.findUnique({
          where: { importHash: row.comment.importHash },
        });
        if (!existingComment) {
          await tx.comment.create({
            data: {
              problemId,
              attemptId,
              category: 'APPROACH',
              content: row.comment.content,
              source: 'IMPORT',
              importHash: row.comment.importHash,
            },
          });
        }
      }
    }

    return tx.importBatch.create({
      data: {
        filename,
        workbookType: preview.detectedFormat,
        sheetName: preview.selectedSheet,
        totalRows: preview.totalParsed,
        createdCount,
        updatedCount,
        skippedCount,
        errorCount: preview.errors.length,
        reportJson: JSON.stringify({
          warningCount: preview.warningCount,
          duplicateInFileCount: preview.duplicateInFileCount,
          errors: preview.errors,
        }),
      },
    });
  });

  return {
    batch,
    summary: {
      totalRows: preview.totalParsed,
      createdCount,
      updatedCount,
      skippedCount,
      errorCount: preview.errors.length,
      warningCount: preview.warningCount,
    },
  };
}

export async function listImportBatches() {
  return prisma.importBatch.findMany({
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
}

export async function exportProblems(format: 'csv' | 'xlsx') {
  const problems = await prisma.problem.findMany({
    orderBy: [{ leetcodeNumber: 'asc' }, { id: 'asc' }],
    include: {
      topics: { include: { topic: true } },
      attempts: { orderBy: { createdAt: 'desc' }, take: 1 },
      comments: { orderBy: { createdAt: 'desc' }, take: 1 },
      _count: { select: { attempts: true, comments: true } },
    },
  });

  const headers = [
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
  ];

  const rows = problems.map((p) => {
    const latest = p.attempts[0];
    return [
      p.id,
      p.leetcodeNumber ?? '',
      p.title,
      p.leetcodeUrl ?? '',
      p.difficulty,
      p.status,
      p.needsReview ? 'YES' : 'NO',
      p.topics.map((t) => t.topic.name).join(', '),
      p._count.attempts,
      latest?.outcome ?? '',
      latest ? (latest.solvedIndependently ? 'YES' : 'NO') : '',
      latest?.totalTimeMin ?? '',
      p.lastSolvedAt ? p.lastSolvedAt.toISOString().slice(0, 10) : '',
      p.comments[0]?.content ?? '',
    ];
  });

  if (format === 'csv') {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `leetcode-tracker-${new Date().toISOString().slice(0, 10)}.csv`,
      body: Buffer.from(csv, 'utf-8'),
    };
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('LeetCode Tracker');
  ws.addRow(headers);
  for (const r of rows) ws.addRow(r);
  const arrBuf = await wb.xlsx.writeBuffer();
  return {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `leetcode-tracker-${new Date().toISOString().slice(0, 10)}.xlsx`,
    body: Buffer.from(arrBuf),
  };
}
