import { prisma } from '../../db/index.js';
import { slugify } from '../../lib/slug.js';
import { tagProblemWithUnknownIfNeeded } from '../companies/companies.service.js';
import {
  parseWorkbookBuffer,
  type ParsedWorkbookRow,
  type WorkbookFormat,
} from './workbook-parser.js';

export type { ParsedWorkbookRow, WorkbookFormat };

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

export async function previewWorkbook(
  buffer: ArrayBuffer | Buffer,
  filename: string,
  requestedSheet?: string
): Promise<WorkbookPreviewResult> {
  const parsed = await parseWorkbookBuffer(buffer, filename, requestedSheet);

  const existing = await prisma.problem.findMany({
    where: { slug: { in: parsed.uniqueSlugs } },
    select: { slug: true },
  });

  return {
    filename: parsed.filename,
    sheets: parsed.sheets,
    selectedSheet: parsed.selectedSheet,
    detectedFormat: parsed.detectedFormat,
    totalParsed: parsed.rows.length,
    duplicateInFileCount: parsed.duplicateInFileCount,
    existingMatchCount: existing.length,
    warningCount: parsed.warningCount,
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
      const existingProblem = await tx.problem.findUnique({ where: { slug: row.slug } });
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
        problemId = existingProblem.id;
        const patch: Record<string, unknown> = {};
        if (!existingProblem.leetcodeUrl && row.leetcodeUrl) patch.leetcodeUrl = row.leetcodeUrl;
        if (!existingProblem.leetcodeNumber && row.leetcodeNumber) {
          patch.leetcodeNumber = row.leetcodeNumber;
        }
        if (preview.detectedFormat === 'TRACKING_LOG') {
          if (existingProblem.status === 'NOT_STARTED' && row.status !== 'NOT_STARTED') {
            patch.status = row.status;
            patch.needsReview = row.needsReview;
          }
          if (!existingProblem.lastAttemptedAt && row.attempt?.attemptedAt) {
            patch.lastAttemptedAt = new Date(row.attempt.attemptedAt);
          }
          if (!existingProblem.lastSolvedAt && row.attempt?.outcome === 'ACCEPTED' && row.attempt.attemptedAt) {
            patch.lastSolvedAt = new Date(row.attempt.attemptedAt);
          }
        }

        if (Object.keys(patch).length > 0) {
          await tx.problem.update({ where: { id: problemId }, data: patch });
          updatedCount++;
        } else {
          skippedCount++;
        }
      }

      for (const topicName of row.topics) {
        const topicId = topicIdByName.get(topicName);
        if (!topicId) continue;
        await tx.problemTopic.upsert({
          where: { problemId_topicId: { problemId, topicId } },
          update: {},
          create: { problemId, topicId },
        });
      }

      let attemptId: number | null = null;
      if (row.attempt) {
        const existingAttempt = await tx.attempt.findUnique({
          where: { importHash: row.attempt.importHash },
        });
        if (existingAttempt) {
          attemptId = existingAttempt.id;
        } else {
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
        }
      }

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

  const imported = await prisma.problem.findMany({
    where: { slug: { in: uniqueRows.map((r) => r.slug) } },
    select: { id: true },
  });
  for (const problem of imported) {
    await tagProblemWithUnknownIfNeeded(problem.id);
  }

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
