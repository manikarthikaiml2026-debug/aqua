import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { AppError } from '../utils/errors';

type RequestSegment = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, segment: RequestSegment = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse(req[segment]);
      (req as unknown as Record<string, unknown>)[segment] = parsed;
      return next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(
          new AppError(400, 'Validation failed', 'VALIDATION_ERROR', err.flatten().fieldErrors)
        );
      }
      return next(err);
    }
  };
}
