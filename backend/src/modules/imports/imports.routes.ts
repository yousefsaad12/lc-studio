import { Hono } from 'hono';
import { AppError } from '../../lib/errors.js';
import {
  commitWorkbookImport,
  listImportBatches,
  previewWorkbook,
} from './imports.service.js';
import { exportProblems } from './exporter.js';

export const importsRoutes = new Hono()
  .get('/batches', async (c) => {
    const batches = await listImportBatches();
    return c.json({ data: batches });
  })
  .post('/preview', async (c) => {
    const formData = await c.req.formData();
    const file = formData.get('file');
    const sheet = formData.get('sheet');

    if (!file || !(file instanceof File)) {
      throw new AppError(400, 'MISSING_FILE', 'Upload an .xlsx workbook in the "file" field');
    }

    const buffer = await file.arrayBuffer();
    const preview = await previewWorkbook(
      buffer,
      file.name,
      typeof sheet === 'string' && sheet ? sheet : undefined
    );

    return c.json({ data: preview });
  })
  .post('/commit', async (c) => {
    const formData = await c.req.formData();
    const file = formData.get('file');
    const sheet = formData.get('sheet');

    if (!file || !(file instanceof File)) {
      throw new AppError(400, 'MISSING_FILE', 'Upload an .xlsx workbook in the "file" field');
    }

    const buffer = await file.arrayBuffer();
    const result = await commitWorkbookImport(
      buffer,
      file.name,
      typeof sheet === 'string' && sheet ? sheet : undefined
    );

    return c.json({ data: result }, 201);
  })
  .get('/export', async (c) => {
    const format = c.req.query('format') === 'xlsx' ? 'xlsx' : 'csv';
    const exported = await exportProblems(format);
    c.header('Content-Type', exported.contentType);
    c.header('Content-Disposition', `attachment; filename="${exported.filename}"`);
    return c.body(exported.body);
  });
