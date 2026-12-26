import { backfillUnknownCompanies, importBundledIbmCsv } from '../modules/companies/companies.service.js';

async function main() {
  console.log('[Companies] Backfilling untagged problems with Unknown…');
  const backfill = await backfillUnknownCompanies();
  console.log('[Companies] Backfill:', backfill);

  console.log('[Companies] Importing bundled IBM CSV…');
  const ibm = await importBundledIbmCsv();
  console.log('[Companies] IBM import:', {
    totalRows: ibm.totalRows,
    matchedCount: ibm.matchedCount,
    createdCount: ibm.createdCount,
    linkedCount: ibm.linkedCount,
    skippedCount: ibm.skippedCount,
    errorCount: ibm.errorCount,
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[Companies] Failed:', err);
    process.exit(1);
  });
