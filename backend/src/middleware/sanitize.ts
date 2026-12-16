import { Request, Response, NextFunction } from 'express';

/**
 * Recursively strips MongoDB operator keys ($...) and prototype-pollution keys
 * from incoming request body, query, and params.
 */
function stripDangerousKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripDangerousKeys);
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor') {
        continue;
      }
      clean[k] = stripDangerousKeys(v);
    }
    return clean;
  }
  return value;
}

export function sanitizeRequest(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = stripDangerousKeys(req.query) as Request['query'];
  }
  if (req.params && typeof req.params === 'object') {
    req.params = stripDangerousKeys(req.params) as Request['params'];
  }
  next();
}
