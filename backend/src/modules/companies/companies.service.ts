import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma, type Prisma } from '../../db/index.js';
import { AppError } from '../../lib/errors.js';
import {
  extractAnyProblemSlugFromUrl,
  extractSlugFromUrl,
  normalizeTitleKey,
  slugify,
} from '../../lib/slug.js';
import { parseCompanyCsv, type CompanyCsvRow } from './company-csv.js';
import type { ListCompanyProblemsQuery } from './companies.schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '../../..');
export const IBM_CSV_PATH = path.join(backendDir, 'data', 'ibm-all.csv');

export const UNKNOWN_COMPANY_NAME = 'Unknown';
export const UNKNOWN_COMPANY_SLUG = 'unknown';

export interface CompanyTag {
  id: number;
  name: string;
  slug: string;
  frequency: number | null;
}

export function mapCompanyTags(
  links: Array<{ frequency: number | null; company: { id: number; name: string; slug: string } }>
): CompanyTag[] {
  return links
    .map((link) => ({
      id: link.company.id,
      name: link.company.name,
      slug: link.company.slug,
      frequency: link.frequency,
    }))
    .sort((a, b) => {
      if (a.slug === UNKNOWN_COMPANY_SLUG) return 1;
      if (b.slug === UNKNOWN_COMPANY_SLUG) return -1;
      return a.name.localeCompare(b.name);
    });
}

export async function ensureCompany(name: string) {
  const trimmed = name.trim();
  const slug = slugify(trimmed);
  if (!slug) {
    throw new AppError(400, 'INVALID_COMPANY', 'Company name must contain letters or numbers');
  }
  return prisma.company.upsert({
    where: { slug },
    update: {},
    create: { name: trimmed, slug },
  });
}

export async function ensureUnknownCompany() {
  return prisma.company.upsert({
    where: { slug: UNKNOWN_COMPANY_SLUG },
    update: {},
    create: { name: UNKNOWN_COMPANY_NAME, slug: UNKNOWN_COMPANY_SLUG },
  });
}

export async function tagProblemWithUnknownIfNeeded(problemId: number) {
  const unknown = await ensureUnknownCompany();
  const realTag = await prisma.problemCompany.findFirst({
    where: {
      problemId,
      company: { slug: { not: UNKNOWN_COMPANY_SLUG } },
    },
  });
  if (realTag) {
    await prisma.problemCompany.deleteMany({
      where: { problemId, companyId: unknown.id },
    });
    return;
  }

  await prisma.problemCompany.upsert({
    where: { problemId_companyId: { problemId, companyId: unknown.id } },
    update: {},
    create: { problemId, companyId: unknown.id },
  });
}

export async function backfillUnknownCompanies() {
  const unknown = await ensureUnknownCompany();
  const untagged = await prisma.problem.findMany({
    where: { companies: { none: {} } },
    select: { id: true },
  });

  if (untagged.length > 0) {
    await prisma.problemCompany.createMany({
      data: untagged.map((p) => ({ problemId: p.id, companyId: unknown.id })),
    });
  }

  const taggedWithReal = await prisma.problemCompany.findMany({
    where: { company: { slug: { not: UNKNOWN_COMPANY_SLUG } } },
    select: { problemId: true },
    distinct: ['problemId'],
  });
  if (taggedWithReal.length > 0) {
    await prisma.problemCompany.deleteMany({
      where: {
        companyId: unknown.id,
        problemId: { in: taggedWithReal.map((r) => r.problemId) },
      },
    });
  }

  return {
    unknownCompanyId: unknown.id,
    backfilledCount: untagged.length,
  };
}

function normalizeThreeWayStatus(
  status: string,
  needsReview: boolean
): 'SOLVED' | 'NEEDS_REVIEW' | 'NOT_STARTED' {
  if (status === 'SOLVED' && !needsReview) return 'SOLVED';
  if (status === 'NEEDS_REVIEW' || status === 'FAILED' || needsReview) return 'NEEDS_REVIEW';
  return 'NOT_STARTED';
}

export async function listCompanies() {
  await backfillUnknownCompanies();

  const companies = await prisma.company.findMany({
    include: {
      problems: {
        include: {
          problem: { select: { status: true, needsReview: true } },
        },
      },
    },
  });

  return companies
    .map((company) => {
      let solvedCount = 0;
      let needsReviewCount = 0;
      let notStartedCount = 0;
      for (const link of company.problems) {
        const norm = normalizeThreeWayStatus(link.problem.status, link.problem.needsReview);
        if (norm === 'SOLVED') solvedCount++;
        else if (norm === 'NEEDS_REVIEW') needsReviewCount++;
        else notStartedCount++;
      }
      return {
        id: company.id,
        name: company.name,
        slug: company.slug,
        createdAt: company.createdAt,
        problemCount: company.problems.length,
        solvedCount,
        needsReviewCount,
        notStartedCount,
      };
    })
    .sort((a, b) => {
      if (a.slug === UNKNOWN_COMPANY_SLUG) return 1;
      if (b.slug === UNKNOWN_COMPANY_SLUG) return -1;
      return a.name.localeCompare(b.name);
    });
}

export async function getCompanyBySlug(slug: string) {
  const company = await prisma.company.findUnique({ where: { slug: slugify(slug) } });
  if (!company) {
    throw new AppError(404, 'COMPANY_NOT_FOUND', `Company "${slug}" not found`);
  }
  return company;
}

const DIFF_RANK: Record<string, number> = { EASY: 1, MEDIUM: 2, HARD: 3 };
const STATUS_RANK: Record<string, number> = { NOT_STARTED: 1, NEEDS_REVIEW: 2, FAILED: 2, SOLVED: 3 };

export async function listCompanyProblems(slug: string, query: ListCompanyProblemsQuery) {
  const company = await getCompanyBySlug(slug);
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(500, Math.max(1, query.pageSize ?? 50));

  const links = await prisma.problemCompany.findMany({
    where: { companyId: company.id },
    include: {
      problem: {
        include: {
          topics: { include: { topic: true } },
          companies: { include: { company: true } },
          attempts: {
            orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
          },
          comments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          _count: { select: { attempts: true, comments: true, reviews: true } },
        },
      },
    },
  });

  const search = query.search?.trim().toLowerCase() ?? '';
  const difficulties = query.difficulty?.split(',').filter(Boolean) ?? [];
  const statuses = query.status?.split(',').filter(Boolean) ?? [];
  const topics = query.topic?.split(',').filter(Boolean).map(slugify) ?? [];

  let items = links.map((link) => {
    const p = link.problem;
    return {
      ...p,
      frequency: link.frequency,
      topics: p.topics.map((t) => t.topic),
      companies: mapCompanyTags(p.companies),
      latestAttempt: p.attempts[0] ?? null,
      latestComment: p.comments[0] ?? null,
      attemptCount: p._count.attempts,
      commentCount: p._count.comments,
      reviewCount: p._count.reviews,
    };
  });

  items = items.filter((p) => {
    if (search) {
      const hay = `${p.title} ${p.originalTitle ?? ''} ${p.leetcodeNumber ?? ''} ${p.latestComment?.content ?? ''}`.toLowerCase();
      if (!hay.includes(search) && !p.topics.some((t) => t.name.toLowerCase().includes(search))) {
        return false;
      }
    }
    if (difficulties.length > 0 && !difficulties.includes(p.difficulty)) return false;
    if (topics.length > 0 && !p.topics.some((t) => topics.includes(t.slug))) return false;
    if (query.needsReview === 'true' && !p.needsReview && p.status !== 'NEEDS_REVIEW') return false;
    if (query.needsReview === 'false' && (p.needsReview || p.status === 'NEEDS_REVIEW')) return false;
    if (query.independent === 'true' && !p.attempts.some((a) => a.solvedIndependently)) return false;
    if (query.independent === 'false' && !p.attempts.some((a) => !a.solvedIndependently)) return false;
    if (statuses.length > 0) {
      const norm = normalizeThreeWayStatus(p.status, p.needsReview);
      const wantsThreeWay = statuses.some(
        (s) => s === 'SOLVED' || s === 'NEEDS_REVIEW' || s === 'NOT_STARTED'
      );
      if (wantsThreeWay) {
        if (!statuses.includes(norm)) return false;
      } else if (!statuses.includes(p.status)) {
        return false;
      }
    }
    return true;
  });

  const defaultSortBy = company.slug === UNKNOWN_COMPANY_SLUG ? 'title' : 'frequency';
  const sortBy = query.sortBy || defaultSortBy;
  const sortDir = query.sortDir ?? (sortBy === 'frequency' ? 'desc' : 'asc');
  const dir = sortDir === 'asc' ? 1 : -1;

  items.sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case 'frequency':
        cmp = (a.frequency ?? -1) - (b.frequency ?? -1);
        break;
      case 'difficulty':
        cmp = (DIFF_RANK[a.difficulty] ?? 2) - (DIFF_RANK[b.difficulty] ?? 2);
        break;
      case 'status':
        cmp =
          (STATUS_RANK[normalizeThreeWayStatus(a.status, a.needsReview)] ?? 0) -
          (STATUS_RANK[normalizeThreeWayStatus(b.status, b.needsReview)] ?? 0);
        break;
      case 'title':
        cmp = a.title.localeCompare(b.title);
        break;
      case 'leetcodeNumber':
        cmp = (a.leetcodeNumber ?? 0) - (b.leetcodeNumber ?? 0);
        break;
      default:
        cmp = (a.frequency ?? -1) - (b.frequency ?? -1);
    }
    if (cmp === 0) cmp = a.id - b.id;
    return cmp * dir;
  });

  const total = items.length;
  const paged = items.slice((page - 1) * pageSize, page * pageSize);

  return {
    company: {
      id: company.id,
      name: company.name,
      slug: company.slug,
    },
    items: paged,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

interface ProblemMatchIndex {
  bySlug: Map<string, number>;
  byTitleKey: Map<string, number>;
  byNumber: Map<number, number>;
}

async function buildProblemMatchIndex(): Promise<ProblemMatchIndex> {
  const problems = await prisma.problem.findMany({
    select: { id: true, slug: true, title: true, originalTitle: true, leetcodeUrl: true, leetcodeNumber: true },
  });

  const bySlug = new Map<string, number>();
  const byTitleKey = new Map<string, number>();
  const byNumber = new Map<number, number>();

  for (const p of problems) {
    bySlug.set(p.slug.toLowerCase(), p.id);
    const urlSlug = extractAnyProblemSlugFromUrl(p.leetcodeUrl);
    if (urlSlug) bySlug.set(urlSlug, p.id);
    const titleSlug = slugify(p.title);
    if (titleSlug && !bySlug.has(titleSlug)) bySlug.set(titleSlug, p.id);

    const titleKey = normalizeTitleKey(p.title);
    if (titleKey && !byTitleKey.has(titleKey)) byTitleKey.set(titleKey, p.id);
    if (p.originalTitle) {
      const originalKey = normalizeTitleKey(p.originalTitle);
      if (originalKey && !byTitleKey.has(originalKey)) byTitleKey.set(originalKey, p.id);
    }
    if (p.leetcodeNumber && !byNumber.has(p.leetcodeNumber)) {
      byNumber.set(p.leetcodeNumber, p.id);
    }
  }

  return { bySlug, byTitleKey, byNumber };
}

function matchProblemId(row: CompanyCsvRow, index: ProblemMatchIndex): number | null {
  const urlSlug = extractAnyProblemSlugFromUrl(row.url) ?? extractSlugFromUrl(row.url);
  if (urlSlug && index.bySlug.has(urlSlug)) return index.bySlug.get(urlSlug)!;

  const titleSlug = slugify(row.title);
  if (titleSlug && index.bySlug.has(titleSlug)) return index.bySlug.get(titleSlug)!;

  const titleKey = normalizeTitleKey(row.title);
  if (titleKey && index.byTitleKey.has(titleKey)) return index.byTitleKey.get(titleKey)!;

  if (row.leetcodeNumber && index.byNumber.has(row.leetcodeNumber)) {
    return index.byNumber.get(row.leetcodeNumber)!;
  }

  return null;
}

async function uniqueSlugForNewProblem(base: string): Promise<string> {
  let slug = base || `problem-${Date.now().toString(36)}`;
  const existing = await prisma.problem.findUnique({ where: { slug } });
  if (!existing) return slug;
  return `${slug}-${Date.now().toString(36)}`;
}

export interface CompanyImportSummary {
  company: { id: number; name: string; slug: string };
  filename: string;
  totalRows: number;
  matchedCount: number;
  createdCount: number;
  linkedCount: number;
  updatedFrequencyCount: number;
  skippedCount: number;
  errorCount: number;
  errors: Array<{ rowNumber: number; message: string }>;
}

export async function importCompanyCsv(options: {
  companyName: string;
  csvText: string;
  filename: string;
}): Promise<CompanyImportSummary> {
  const company = await ensureCompany(options.companyName);
  if (company.slug === UNKNOWN_COMPANY_SLUG) {
    throw new AppError(400, 'INVALID_COMPANY', 'Cannot import problems into the Unknown placeholder company');
  }

  const parsed = parseCompanyCsv(options.csvText);
  const unknown = await ensureUnknownCompany();
  const index = await buildProblemMatchIndex();

  let matchedCount = 0;
  let createdCount = 0;
  let linkedCount = 0;
  let updatedFrequencyCount = 0;
  let skippedCount = 0;

  for (const row of parsed.rows) {
    let problemId = matchProblemId(row, index);

    if (problemId) {
      matchedCount++;
    } else {
      const urlSlug = extractAnyProblemSlugFromUrl(row.url) ?? extractSlugFromUrl(row.url);
      const baseSlug = urlSlug ?? slugify(row.title);
      const slug = await uniqueSlugForNewProblem(baseSlug);
      const created = await prisma.problem.create({
        data: {
          slug,
          title: row.title,
          originalTitle: row.title,
          leetcodeNumber: row.leetcodeNumber,
          leetcodeUrl: row.url,
          difficulty: row.difficulty,
          status: 'NOT_STARTED',
          needsReview: false,
          sourceWorkbook: options.filename,
          sourceSheet: company.name,
          sourceRow: row.rowNumber,
        },
      });
      problemId = created.id;
      createdCount++;
      index.bySlug.set(slug, problemId);
      if (urlSlug) index.bySlug.set(urlSlug, problemId);
      const titleKey = normalizeTitleKey(row.title);
      if (titleKey) index.byTitleKey.set(titleKey, problemId);
      if (row.leetcodeNumber) index.byNumber.set(row.leetcodeNumber, problemId);
    }

    const existingLink = await prisma.problemCompany.findUnique({
      where: { problemId_companyId: { problemId, companyId: company.id } },
    });

    if (!existingLink) {
      await prisma.problemCompany.create({
        data: {
          problemId,
          companyId: company.id,
          frequency: row.frequency,
        },
      });
      linkedCount++;
    } else if (row.frequency !== null && existingLink.frequency !== row.frequency) {
      await prisma.problemCompany.update({
        where: { id: existingLink.id },
        data: { frequency: row.frequency },
      });
      updatedFrequencyCount++;
    } else {
      skippedCount++;
    }

    await prisma.problemCompany.deleteMany({
      where: { problemId, companyId: unknown.id },
    });

    // Fill missing catalog metadata on matched problems without touching progress fields.
    const existing = await prisma.problem.findUnique({
      where: { id: problemId },
      select: { leetcodeUrl: true, leetcodeNumber: true },
    });
    if (existing) {
      const patch: Prisma.ProblemUpdateInput = {};
      if (!existing.leetcodeUrl && row.url) patch.leetcodeUrl = row.url;
      if (!existing.leetcodeNumber && row.leetcodeNumber) patch.leetcodeNumber = row.leetcodeNumber;
      if (Object.keys(patch).length > 0) {
        await prisma.problem.update({ where: { id: problemId }, data: patch });
      }
    }
  }

  await backfillUnknownCompanies();

  return {
    company: { id: company.id, name: company.name, slug: company.slug },
    filename: options.filename,
    totalRows: parsed.rows.length,
    matchedCount,
    createdCount,
    linkedCount,
    updatedFrequencyCount,
    skippedCount,
    errorCount: parsed.errors.length,
    errors: parsed.errors,
  };
}

export async function importBundledIbmCsv() {
  const csvText = await fs.readFile(IBM_CSV_PATH, 'utf8');
  return importCompanyCsv({
    companyName: 'IBM',
    csvText,
    filename: 'ibm-all.csv',
  });
}

export async function setupCompaniesAndImportIbm() {
  const backfill = await backfillUnknownCompanies();
  const ibm = await importBundledIbmCsv();
  return { backfill, ibm };
}
