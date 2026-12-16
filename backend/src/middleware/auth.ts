import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserRole } from '../models';
import { AppError } from '../utils/errors';

export interface AuthUserPayload {
  sub: string;
  role: UserRole;
  email?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * O(1) stateless JWT verification middleware.
 * Protects all authenticated farmer and admin endpoints.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new AppError(401, 'Authentication token required', 'UNAUTHORIZED'));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthUserPayload;
    if (!decoded || !decoded.sub || !decoded.role) {
      return next(new AppError(401, 'Invalid authentication token', 'UNAUTHORIZED'));
    }
    req.user = {
      sub: decoded.sub,
      role: decoded.role,
      email: decoded.email,
    };
    return next();
  } catch {
    return next(new AppError(401, 'Invalid or expired authentication token', 'TOKEN_EXPIRED'));
  }
}

/**
 * Attaches req.user when a valid Bearer token is present, without blocking anonymous farmer browse.
 */
export function attachOptionalUser(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthUserPayload;
    if (decoded?.sub && decoded?.role) {
      req.user = { sub: decoded.sub, role: decoded.role, email: decoded.email };
    }
  } catch {
    // Ignore invalid/expired token on optional-auth browse endpoints
  }
  return next();
}

/**
 * Role-based authorization middleware (O(1) role check from verified JWT).
 */
export function authorize(...allowedRoles: UserRole[]) {
  const roleSet = new Set<UserRole>(allowedRoles);
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
    }
    if (!roleSet.has(req.user.role)) {
      return next(new AppError(403, 'Forbidden: insufficient permissions', 'FORBIDDEN'));
    }
    return next();
  };
}
