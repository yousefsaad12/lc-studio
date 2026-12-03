import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { commitWorkbookImport, previewWorkbook } from '../modules/imports/imports.service.js';
import { extractAndValidateAIJson } from '../modules/ai/ai.provider.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '../..');
const primaryWorkbookPath = path.join(backendDir, 'data', 'LeetCode (1).xlsx');
const app = createApp();

describe('Workbook Import & Idempotency', () => {
  it('previews LeetCode (1).xlsx accurately with all 92 active records', async () => {
    const buffer = await fs.readFile(primaryWorkbookPath);
    const preview = await previewWorkbook(buffer, 'LeetCode (1).xlsx');

    expect(preview.detectedFormat).toBe('TRACKING_LOG');
    expect(preview.selectedSheet).toBe('LeetCode');
    expect(preview.totalParsed).toBe(92);
    expect(preview.errors).toHaveLength(0);

    // Verify untitled rows 3-5 are preserved with needsMetadata=true
    const untitled = preview.rows.filter((r) => r.needsMetadata);
    expect(untitled).toHaveLength(3);

    // Verify URL-as-name row 58 was cleanly normalized
    const maxAbs = preview.rows.find((r) => r.slug === 'maximum-absolute-sum-of-any-subarray');
    expect(maxAbs).toBeDefined();
    expect(maxAbs?.leetcodeUrl).toContain('maximum-absolute-sum-of-any-subarray');

    // Verify comments count matches workbook (42 non-empty comments)
    const withComments = preview.rows.filter((r) => r.comment !== null);
    expect(withComments).toHaveLength(42);
  });

  it('commits LeetCode (1).xlsx idempotently without duplicating records', async () => {
    const buffer = await fs.readFile(primaryWorkbookPath);
    const secondRun = await commitWorkbookImport(buffer, 'LeetCode (1).xlsx');
    expect(secondRun.summary.createdCount).toBe(0);
    expect(secondRun.summary.errorCount).toBe(0);
  });
});

describe('REST API Endpoints', () => {
  it('GET /api/health returns ok', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.status).toBe('ok');
  });

  it('GET /api/problems returns seeded workbook data with pagination and filtering', async () => {
    const res = await app.request('/api/problems?pageSize=25');
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.data.pagination.total).toBeGreaterThanOrEqual(92);
    expect(json.data.items.length).toBe(25);

    const revisitRes = await app.request('/api/problems?needsReview=true');
    const revisitJson = (await revisitRes.json()) as any;
    expect(revisitJson.data.pagination.total).toBeGreaterThan(0);
  });

  it('supports Problem CRUD, Attempt logging, and Comment creation', async () => {
    // Create problem
    const createRes = await app.request('/api/problems', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Test Vitest Sliding Window Problem',
        leetcodeNumber: 99999,
        difficulty: 'MEDIUM',
        status: 'IN_PROGRESS',
        topics: ['Sliding Window'],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = ((await createRes.json()) as any).data;
    expect(created.id).toBeTypeOf('number');

    // Log attempt
    const attemptRes = await app.request('/api/attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemId: created.id,
        outcome: 'ACCEPTED',
        solvingMode: 'INDEPENDENT',
        solvedIndependently: true,
        submitCount: 1,
        readingTimeMin: 3,
        thinkingTimeMin: 8,
        codingTimeMin: 5,
        debugTimeMin: 1,
        markForReview: false,
      }),
    });
    expect(attemptRes.status).toBe(201);
    const attempt = ((await attemptRes.json()) as any).data;
    expect(attempt.totalTimeMin).toBe(17);

    // Add comment
    const commentRes = await app.request('/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemId: created.id,
        attemptId: attempt.id,
        category: 'INSIGHT',
        content: 'Shrink left pointer while window violates constraint.',
      }),
    });
    expect(commentRes.status).toBe(201);

    // Verify detail endpoint
    const detailRes = await app.request(`/api/problems/${created.id}`);
    expect(detailRes.status).toBe(200);
    const detail = ((await detailRes.json()) as any).data;
    expect(detail.status).toBe('SOLVED');
    expect(detail.attempts).toHaveLength(1);
    expect(detail.comments).toHaveLength(1);

    // Clean up test problem
    const delRes = await app.request(`/api/problems/${created.id}`, { method: 'DELETE' });
    expect(delRes.status).toBe(200);
  });

  it('GET /api/analytics/overview returns real database-backed metrics', async () => {
    const res = await app.request('/api/analytics/overview');
    expect(res.status).toBe(200);
    const data = ((await res.json()) as any).data;

    expect(data.overview.totalProblems).toBeGreaterThanOrEqual(92);
    expect(data.overview.totalComments).toBeGreaterThanOrEqual(42);
    expect(data.byDifficulty).toHaveLength(3);
    expect(data.byTopic.length).toBeGreaterThan(5);
    expect(data.performance.timeBreakdown.avgThinkingMin).toBeGreaterThan(0);
  });

  it('GET /api/analytics/weekly detects weekly gaps, hardest problems, and practice drills', async () => {
    const res = await app.request('/api/analytics/weekly?weekStart=2026-11-30');
    expect(res.status).toBe(200);
    const data = ((await res.json()) as any).data;

    expect(data.week.weekStart).toBe('2026-11-30');
    expect(data.week.weekEnd).toBe('2026-12-06');
    expect(data.dailyActivity).toHaveLength(7);
    expect(data.timePhases).toHaveLength(4);
    expect(data.availableWeeks.length).toBeGreaterThan(0);

    // If week 2026-11-30 has attempts in DB, verify gap & friction outputs are structured properly
    expect(data.summary.attemptCount).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(data.gaps.topics)).toBe(true);
    expect(Array.isArray(data.gaps.process)).toBe(true);
    expect(Array.isArray(data.hardestProblems)).toBe(true);
    expect(Array.isArray(data.practicePlan.revisitThisWeek)).toBe(true);
    expect(Array.isArray(data.practicePlan.recommendedNext)).toBe(true);

    if (data.summary.attemptCount > 0) {
      expect(data.hardestProblems.length).toBeGreaterThan(0);
      expect(data.hardestProblems[0].frictionScore).toBeGreaterThan(0);
      expect(data.gaps.topics.length).toBeGreaterThan(0);
      expect(data.practicePlan.recommendedNext.length).toBeGreaterThan(0);
      expect(data.weeklyNotes).toBeDefined();
      expect(Array.isArray(data.weeklyNotes.trippedPoints)).toBe(true);
      expect(Array.isArray(data.weeklyNotes.rememberPoints)).toBe(true);
      expect(Array.isArray(data.weeklyNotes.entries)).toBe(true);
      expect(Array.isArray(data.weeklyNotes.problemsMissingNotes)).toBe(true);
    }
  });

  it('supports Revisit scheduling (+7d), queue buckets, and completion check-off', async () => {
    // 1. Create a failed problem
    const createRes = await app.request('/api/problems', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Test Vitest Revisit Queue Problem',
        leetcodeNumber: 99998,
        difficulty: 'MEDIUM',
        status: 'NEEDS_REVIEW',
        needsReview: true,
        topics: ['Dynamic Programming'],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = ((await createRes.json()) as any).data;

    // 2. Schedule revisit in +7 days
    const schedRes = await app.request('/api/reviews/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId: created.id, days: 7 }),
    });
    expect(schedRes.status).toBe(201);

    // 3. Verify it shows up in GET /api/reviews under upcoming
    const listRes = await app.request('/api/reviews');
    expect(listRes.status).toBe(200);
    const queue = ((await listRes.json()) as any).data;
    expect(queue.upcoming.some((p: any) => p.id === created.id)).toBe(true);

    // 4. Complete revisit as SOLVED_SOLO
    const completeRes = await app.request('/api/reviews/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemId: created.id,
        result: 'SOLVED_SOLO',
        notes: 'Solved cleanly without hints on 7-day revisit!',
      }),
    });
    expect(completeRes.status).toBe(200);
    const completed = ((await completeRes.json()) as any).data;
    expect(completed.problem.status).toBe('SOLVED');
    expect(completed.problem.needsReview).toBe(false);
    expect(completed.problem.nextReviewAt).toBeNull();

    // Clean up test problem
    const delRes = await app.request(`/api/problems/${created.id}`, { method: 'DELETE' });
    expect(delRes.status).toBe(200);
  });

  it('GET /api/graph returns comment-driven nodes and edges with evidence', async () => {
    const syncRes = await app.request('/api/graph/sync', { method: 'POST' });
    expect(syncRes.status).toBe(200);
    const res = await app.request('/api/graph');
    expect(res.status).toBe(200);
    const data = ((await res.json()) as any).data;

    expect(data.nodes.length).toBeGreaterThan(20);
    expect(data.edges.length).toBeGreaterThan(15);
    const mistakeNodes = data.nodes.filter((n: any) => n.type === 'MISTAKE');
    expect(mistakeNodes.length).toBeGreaterThan(0);
    const problemNodes = data.nodes.filter((n: any) => n.type === 'PROBLEM');
    expect(problemNodes.every((n: any) => (n.problem?._count?.comments ?? 0) > 0)).toBe(true);
  });
});

describe('AI Structured Output Validation', () => {
  it('parses and validates fenced JSON from Gemini CLI output', () => {
    const sample = [
      'Here is the analysis:',
      '```json',
      JSON.stringify({
        summary: 'Strong array fundamentals; recurring rush errors.',
        insights: [
          {
            category: 'MISTAKE',
            title: 'Skipping constraint validation',
            description: 'Multiple comments cite rushing before checking constraints.',
            confidence: 0.91,
            evidence: [{ problemId: 1, commentId: 2, quote: 'I just rush too much' }],
          },
        ],
        relationships: [
          {
            sourceKey: 'problem:1',
            sourceType: 'PROBLEM',
            sourceLabel: 'Path Sum',
            targetKey: 'mistake:rushing',
            targetType: 'MISTAKE',
            targetLabel: 'Rushing Constraints',
            relationType: 'EXPOSES_MISTAKE',
            confidence: 0.88,
            evidenceSummary: 'Mentioned in comment',
            evidenceCommentIds: [2],
          },
        ],
        recommendations: [
          { title: 'Spend 3m listing edge cases', reason: 'Reduces debug time', relatedProblemIds: [1] },
        ],
      }),
      '```',
    ].join('\n');

    const parsed = extractAndValidateAIJson(sample);
    expect(parsed.insights).toHaveLength(1);
    expect(parsed.relationships).toHaveLength(1);
    expect(parsed.recommendations).toHaveLength(1);
  });

  it('rejects malformed non-JSON AI output cleanly', () => {
    expect(() => extractAndValidateAIJson('Sorry, I cannot comply.')).toThrow();
  });
});
