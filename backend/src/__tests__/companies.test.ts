import fs from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { prisma } from '../db/index.js';
import { parseCompanyCsv } from '../modules/companies/company-csv.js';
import {
  IBM_CSV_PATH,
  backfillUnknownCompanies,
  importBundledIbmCsv,
  importCompanyCsv,
} from '../modules/companies/companies.service.js';

const app = createApp();

describe('Company CSV parser', () => {
  it('parses the bundled IBM CSV with 178 rows and frequency metadata', async () => {
    const text = await fs.readFile(IBM_CSV_PATH, 'utf8');
    const parsed = parseCompanyCsv(text);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.rows).toHaveLength(178);
    expect(parsed.rows[0]?.title).toBe('Two Sum');
    expect(parsed.rows[0]?.frequency).toBe(87.5);
    expect(parsed.rows[0]?.difficulty).toBe('EASY');
  });
});

describe('Unknown company backfill', () => {
  it('tags every problem with at least one company and keeps Unknown only for untagged rows', async () => {
    await backfillUnknownCompanies();

    const problems = await prisma.problem.findMany({
      include: { companies: { include: { company: true } } },
    });
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem.companies.length).toBeGreaterThan(0);
      const slugs = problem.companies.map((c) => c.company.slug);
      if (slugs.some((s) => s !== 'unknown')) {
        expect(slugs).not.toContain('unknown');
      }
    }
  });
});

describe('IBM CSV import', () => {
  it('matches by slug and normalized title, preserves progress, and stays idempotent', async () => {
    const rainWater = await prisma.problem.create({
      data: {
        slug: `company-match-rain-water-${Date.now()}`,
        title: 'Company Match Rain Water',
        leetcodeUrl: 'https://neetcode.io/problems/company-match-rain-water',
        difficulty: 'HARD',
        status: 'SOLVED',
        needsReview: false,
        lastSolvedAt: new Date('2026-01-15T12:00:00.000Z'),
      },
    });
    await prisma.attempt.create({
      data: {
        problemId: rainWater.id,
        outcome: 'ACCEPTED',
        solvedIndependently: true,
        submitCount: 2,
        totalTimeMin: 25,
      },
    });
    await prisma.comment.create({
      data: {
        problemId: rainWater.id,
        category: 'APPROACH',
        content: 'Keep left/right max and move the smaller side.',
        source: 'USER',
      },
    });
    await backfillUnknownCompanies();

    const meetingRooms = await prisma.problem.create({
      data: {
        slug: `company-match-rooms-${Date.now()}`,
        title: 'Company Match Rooms II',
        leetcodeUrl: 'https://neetcode.io/problems/company-match-rooms-ii',
        difficulty: 'MEDIUM',
        status: 'NEEDS_REVIEW',
        needsReview: true,
      },
    });
    await backfillUnknownCompanies();

    const csv = [
      'ID,URL,Title,Difficulty,Acceptance %,Frequency %',
      '42,https://leetcode.com/problems/company-match-rain-water,Company Match Rainwater,Hard,67.3%,75.0%',
      '253,https://leetcode.com/problems/company-match-rooms-ii-csv,Company Match Rooms II,Medium,52.7%,50.0%',
      '999001,https://leetcode.com/problems/company-import-brand-new-problem,Company Import Brand New Problem,Easy,80.0%,37.5%',
    ].join('\n');

    const first = await importCompanyCsv({
      companyName: 'IBM Match Test',
      csvText: csv,
      filename: 'ibm-match-test.csv',
    });
    expect(first.matchedCount).toBe(2);
    expect(first.createdCount).toBe(1);
    expect(first.errorCount).toBe(0);

    const preserved = await prisma.problem.findUnique({
      where: { id: rainWater.id },
      include: {
        attempts: true,
        comments: true,
        companies: { include: { company: true } },
      },
    });
    expect(preserved?.status).toBe('SOLVED');
    expect(preserved?.lastSolvedAt?.toISOString()).toBe('2026-01-15T12:00:00.000Z');
    expect(preserved?.attempts).toHaveLength(1);
    expect(preserved?.comments[0]?.content).toContain('left/right max');
    expect(preserved?.companies.map((c) => c.company.slug)).toContain('ibm-match-test');
    expect(preserved?.companies.map((c) => c.company.slug)).not.toContain('unknown');
    expect(preserved?.companies.find((c) => c.company.slug === 'ibm-match-test')?.frequency).toBe(75);

    const meeting = await prisma.problem.findUnique({
      where: { id: meetingRooms.id },
      include: { companies: { include: { company: true } } },
    });
    expect(meeting?.status).toBe('NEEDS_REVIEW');
    expect(meeting?.needsReview).toBe(true);
    expect(meeting?.companies.map((c) => c.company.slug)).toContain('ibm-match-test');

    const created = await prisma.problem.findFirst({
      where: { title: 'Company Import Brand New Problem' },
      include: { companies: { include: { company: true } } },
    });
    expect(created?.status).toBe('NOT_STARTED');
    expect(created?.leetcodeNumber).toBe(999001);
    expect(created?.companies.map((c) => c.company.slug)).toEqual(['ibm-match-test']);

    const second = await importCompanyCsv({
      companyName: 'IBM Match Test',
      csvText: csv,
      filename: 'ibm-match-test.csv',
    });
    expect(second.createdCount).toBe(0);
    expect(second.linkedCount).toBe(0);

    const linkCount = await prisma.problemCompany.count({
      where: { company: { slug: 'ibm-match-test' } },
    });
    expect(linkCount).toBe(3);

    const stillPreserved = await prisma.problem.findUnique({ where: { id: rainWater.id } });
    expect(stillPreserved?.status).toBe('SOLVED');

    await prisma.problem.deleteMany({
      where: {
        id: { in: [rainWater.id, meetingRooms.id, created!.id] },
      },
    });
    await prisma.company.deleteMany({ where: { slug: 'ibm-match-test' } });
  });

  it('imports the bundled IBM list twice without duplicating links or wiping progress', async () => {
    const twoSum = await prisma.problem.findFirst({
      where: { OR: [{ slug: 'two-sum' }, { title: 'Two Sum' }] },
    });
    expect(twoSum).toBeTruthy();
    const beforeStatus = twoSum!.status;
    const beforeSolvedAt = twoSum!.lastSolvedAt?.toISOString() ?? null;
    const beforeAttempts = await prisma.attempt.count({ where: { problemId: twoSum!.id } });
    const beforeComments = await prisma.comment.count({ where: { problemId: twoSum!.id } });

    const first = await importBundledIbmCsv();
    expect(first.totalRows).toBe(178);
    expect(first.errorCount).toBe(0);

    const ibmLinksAfterFirst = await prisma.problemCompany.count({
      where: { company: { slug: 'ibm' } },
    });
    expect(ibmLinksAfterFirst).toBe(178);

    const second = await importBundledIbmCsv();
    expect(second.createdCount).toBe(0);
    expect(second.linkedCount).toBe(0);

    const ibmLinksAfterSecond = await prisma.problemCompany.count({
      where: { company: { slug: 'ibm' } },
    });
    expect(ibmLinksAfterSecond).toBe(178);

    const after = await prisma.problem.findUnique({ where: { id: twoSum!.id } });
    expect(after?.status).toBe(beforeStatus);
    expect(after?.lastSolvedAt?.toISOString() ?? null).toBe(beforeSolvedAt);
    expect(await prisma.attempt.count({ where: { problemId: twoSum!.id } })).toBe(beforeAttempts);
    expect(await prisma.comment.count({ where: { problemId: twoSum!.id } })).toBe(beforeComments);
  });
});

describe('Company REST endpoints', () => {
  it('GET /api/companies lists IBM and Unknown with progress counts', async () => {
    const res = await app.request('/api/companies');
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    const slugs = json.data.map((c: any) => c.slug);
    expect(slugs).toContain('ibm');
    expect(slugs).toContain('unknown');

    const ibm = json.data.find((c: any) => c.slug === 'ibm');
    expect(ibm.problemCount).toBe(178);
    expect(ibm.solvedCount + ibm.needsReviewCount + ibm.notStartedCount).toBe(ibm.problemCount);
  });

  it('GET /api/companies/ibm/problems filters, sorts by frequency, and includes company tags', async () => {
    const res = await app.request('/api/companies/ibm/problems?pageSize=10&sortBy=frequency&sortDir=desc');
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.data.company.slug).toBe('ibm');
    expect(json.data.items.length).toBe(10);
    expect(json.data.pagination.total).toBe(178);
    expect(json.data.items[0].frequency).toBeGreaterThanOrEqual(json.data.items[1].frequency);
    expect(json.data.items[0].companies.some((c: any) => c.slug === 'ibm')).toBe(true);

    const easy = await app.request('/api/companies/ibm/problems?difficulty=EASY&pageSize=50');
    const easyJson = (await easy.json()) as any;
    expect(easyJson.data.items.every((p: any) => p.difficulty === 'EASY')).toBe(true);

    const search = await app.request('/api/companies/ibm/problems?search=Two%20Sum');
    const searchJson = (await search.json()) as any;
    expect(searchJson.data.items.some((p: any) => p.title === 'Two Sum')).toBe(true);

    const twoSum = searchJson.data.items.find((p: any) => p.title === 'Two Sum');
    const topicSlug = twoSum?.topics?.[0]?.slug;
    if (topicSlug) {
      const byTopic = await app.request(
        `/api/companies/ibm/problems?topic=${encodeURIComponent(topicSlug)}&pageSize=50`
      );
      const byTopicJson = (await byTopic.json()) as any;
      expect(byTopicJson.data.items.length).toBeGreaterThan(0);
      expect(
        byTopicJson.data.items.every((p: any) => p.topics.some((t: any) => t.slug === topicSlug))
      ).toBe(true);
    }

    const independent = await app.request('/api/companies/ibm/problems?independent=true&pageSize=50');
    const independentJson = (await independent.json()) as any;
    expect(
      independentJson.data.items.every((p: any) => p.latestAttempt?.solvedIndependently === true)
    ).toBe(true);

    const assisted = await app.request('/api/companies/ibm/problems?independent=false&pageSize=50');
    const assistedJson = (await assisted.json()) as any;
    expect(
      assistedJson.data.items.every((p: any) => p.latestAttempt?.solvedIndependently === false)
    ).toBe(true);
  });

  it('POST /api/companies/import re-runs the bundled IBM import idempotently', async () => {
    const res = await app.request('/api/companies/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyName: 'IBM', bundled: true }),
    });
    expect(res.status).toBe(201);
    const json = (await res.json()) as any;
    expect(json.data.createdCount).toBe(0);
    expect(json.data.linkedCount).toBe(0);
    expect(json.data.totalRows).toBe(178);
  });

  it('logs R/T/C/D time on a company-listed problem and keeps it in sync with Problems', async () => {
    const problem = await prisma.problem.create({
      data: {
        slug: `company-time-log-${Date.now()}`,
        title: 'Company Time Log Problem',
        leetcodeUrl: 'https://leetcode.com/problems/company-time-log-problem',
        difficulty: 'MEDIUM',
        status: 'NOT_STARTED',
        needsReview: false,
      },
    });
    const company = await prisma.company.create({
      data: { name: 'Time Log Co', slug: `time-log-co-${Date.now()}` },
    });
    await prisma.problemCompany.create({
      data: { problemId: problem.id, companyId: company.id, frequency: 42.5 },
    });

    const upsertRes = await app.request(`/api/attempts/latest/${problem.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        readingTimeMin: 4,
        thinkingTimeMin: 11,
        codingTimeMin: 7,
        debugTimeMin: 3,
      }),
    });
    expect(upsertRes.status).toBe(200);
    const upserted = ((await upsertRes.json()) as any).data;
    expect(upserted.readingTimeMin).toBe(4);
    expect(upserted.thinkingTimeMin).toBe(11);
    expect(upserted.codingTimeMin).toBe(7);
    expect(upserted.debugTimeMin).toBe(3);
    expect(upserted.totalTimeMin).toBe(25);

    const companyRes = await app.request(
      `/api/companies/${company.slug}/problems?search=Company%20Time%20Log%20Problem`
    );
    expect(companyRes.status).toBe(200);
    const companyJson = (await companyRes.json()) as any;
    const listed = companyJson.data.items.find((p: any) => p.id === problem.id);
    expect(listed).toBeTruthy();
    expect(listed.frequency).toBe(42.5);
    expect(listed.latestAttempt.readingTimeMin).toBe(4);
    expect(listed.latestAttempt.thinkingTimeMin).toBe(11);
    expect(listed.latestAttempt.codingTimeMin).toBe(7);
    expect(listed.latestAttempt.debugTimeMin).toBe(3);
    expect(listed.latestAttempt.totalTimeMin).toBe(25);

    const problemsRes = await app.request('/api/problems?search=Company%20Time%20Log%20Problem');
    const problemsJson = (await problemsRes.json()) as any;
    const fromProblems = problemsJson.data.items.find((p: any) => p.id === problem.id);
    expect(fromProblems.latestAttempt.totalTimeMin).toBe(25);
    expect(fromProblems.latestAttempt.thinkingTimeMin).toBe(11);

    const detailRes = await app.request(`/api/problems/${problem.id}`);
    const detail = ((await detailRes.json()) as any).data;
    expect(detail.attempts[0].totalTimeMin).toBe(25);

    await prisma.problem.delete({ where: { id: problem.id } });
    await prisma.company.delete({ where: { id: company.id } });
  });

  it('exposes company tags on existing problem list and detail endpoints', async () => {
    const listRes = await app.request('/api/problems?search=Two%20Sum&pageSize=5');
    const listJson = (await listRes.json()) as any;
    const twoSum = listJson.data.items.find((p: any) => p.title === 'Two Sum');
    expect(twoSum).toBeTruthy();
    expect(Array.isArray(twoSum.companies)).toBe(true);
    expect(twoSum.companies.some((c: any) => c.slug === 'ibm')).toBe(true);

    const detailRes = await app.request(`/api/problems/${twoSum.id}`);
    const detail = ((await detailRes.json()) as any).data;
    expect(detail.companies.some((c: any) => c.slug === 'ibm')).toBe(true);
    expect(detail.status).toBe(twoSum.status);
  });
});
