import { Hono } from 'hono';
import { AppError } from '../../lib/errors.js';
import { parseQuery } from '../../lib/http.js';
import { importCompanyCsvSchema, listCompanyProblemsQuerySchema } from './companies.schema.js';
import {
  importBundledIbmCsv,
  importCompanyCsv,
  listCompanies,
  listCompanyProblems,
} from './companies.service.js';

export const companiesRoutes = new Hono()
  .get('/', async (c) => {
    const data = await listCompanies();
    return c.json({ data });
  })
  .post('/import', async (c) => {
    const contentType = c.req.header('content-type') ?? '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await c.req.formData();
      const file = formData.get('file');
      const companyRaw = formData.get('companyName') ?? formData.get('company');
      const companyName =
        typeof companyRaw === 'string' && companyRaw.trim() ? companyRaw.trim() : 'IBM';

      if (file && file instanceof File) {
        const csvText = await file.text();
        const result = await importCompanyCsv({
          companyName,
          csvText,
          filename: file.name || `${companyName.toLowerCase()}.csv`,
        });
        return c.json({ data: result }, 201);
      }

      if (companyName.toLowerCase() === 'ibm') {
        const result = await importBundledIbmCsv();
        return c.json({ data: result }, 201);
      }

      throw new AppError(400, 'MISSING_FILE', 'Upload a company CSV in the "file" field');
    }

    let body: unknown = {};
    try {
      body = await c.req.json();
    } catch {
      body = {};
    }
    const parsed = importCompanyCsvSchema.parse(body ?? {});
    const companyName = parsed.companyName?.trim() || 'IBM';

    if (parsed.bundled === false) {
      throw new AppError(400, 'MISSING_FILE', 'Upload a company CSV or set bundled import for IBM');
    }

    if (companyName.toLowerCase() !== 'ibm' && parsed.bundled !== true) {
      throw new AppError(
        400,
        'MISSING_FILE',
        'Upload a CSV file to import a company other than the bundled IBM list'
      );
    }

    const result = await importBundledIbmCsv();
    return c.json({ data: result }, 201);
  })
  .get('/:slug/problems', async (c) => {
    const slug = c.req.param('slug');
    const query = parseQuery(c, listCompanyProblemsQuerySchema);
    const data = await listCompanyProblems(slug, query);
    return c.json({ data });
  });
