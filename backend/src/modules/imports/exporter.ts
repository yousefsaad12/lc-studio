import ExcelJS from 'exceljs';
import { prisma } from '../../db/index.js';
import { EXPORT_HEADERS } from '../../config/messages.js';
import { toIsoDate } from '../../lib/dates.js';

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
      p.lastSolvedAt ? toIsoDate(p.lastSolvedAt) : '',
      p.comments[0]?.content ?? '',
    ];
  });

  const dateStamp = toIsoDate(new Date());

  if (format === 'csv') {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [EXPORT_HEADERS.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `leetcode-tracker-${dateStamp}.csv`,
      body: Buffer.from(csv, 'utf-8'),
    };
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('LeetCode Tracker');
  ws.addRow([...EXPORT_HEADERS]);
  for (const r of rows) ws.addRow(r);
  const arrBuf = await wb.xlsx.writeBuffer();
  return {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `leetcode-tracker-${dateStamp}.xlsx`,
    body: Buffer.from(arrBuf),
  };
}
