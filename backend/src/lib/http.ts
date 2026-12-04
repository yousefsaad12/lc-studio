import type { Context } from 'hono';
import type { z, ZodTypeAny } from 'zod';
import { AppError } from './errors.js';

export function parseIdParam(c: Context, paramName = 'id', label = 'resource'): number {
  const raw = c.req.param(paramName) ?? '';
  const id = Number.parseInt(raw, 10);
  if (!Number.isInteger(id) || id <= 0 || String(id) !== raw) {
    throw new AppError(400, 'INVALID_ID', `Invalid ${label} ID`);
  }
  return id;
}

export async function parseJson<S extends ZodTypeAny>(c: Context, schema: S): Promise<z.output<S>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Request body must be valid JSON');
  }
  return schema.parse(body);
}

export function parseQuery<S extends ZodTypeAny>(c: Context, schema: S): z.output<S> {
  return schema.parse(c.req.query());
}

export function notFoundHandler(c: Context) {
  return c.json(
    {
      error: {
        code: 'NOT_FOUND',
        message: `Route ${c.req.method} ${c.req.path} not found`,
      },
    },
    404
  );
}
