import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { commitWorkbookImport } from '../modules/imports/imports.service.js';
import { setupCompaniesAndImportIbm } from '../modules/companies/companies.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '../..');
const primaryWorkbook = path.join(backendDir, 'data', 'LeetCode (1).xlsx');
const neetcodeWorkbook = path.join(backendDir, 'data', 'NeetCode250-Template.xlsx');

async function main() {
  console.log('[Seed] 1/2 Importing primary tracking log:', primaryWorkbook);
  const primaryBuf = await fs.readFile(primaryWorkbook);
  const primaryRes = await commitWorkbookImport(primaryBuf, 'LeetCode (1).xlsx');
  console.log('[Seed] Primary workbook summary:', primaryRes.summary);

  try {
    console.log('[Seed] 2/2 Importing NeetCode 250 roadmap:', neetcodeWorkbook);
    const ncBuf = await fs.readFile(neetcodeWorkbook);
    const ncRes = await commitWorkbookImport(ncBuf, 'NeetCode250-Template.xlsx', 'Template');
    console.log('[Seed] NeetCode 250 summary:', ncRes.summary);
  } catch (err) {
    console.warn('[Seed] Skipped NeetCode 250 workbook:', (err as Error).message);
  }

  console.log('[Seed] 3/3 Backfilling company tags and importing IBM CSV');
  const companies = await setupCompaniesAndImportIbm();
  console.log('[Seed] Unknown backfill:', companies.backfill);
  console.log('[Seed] IBM import:', {
    totalRows: companies.ibm.totalRows,
    matchedCount: companies.ibm.matchedCount,
    createdCount: companies.ibm.createdCount,
    linkedCount: companies.ibm.linkedCount,
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  });
