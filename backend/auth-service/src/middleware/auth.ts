import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface JwtPayload {
  id: number;
  orgId: number;
  role: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

/**
 * Verifies the Bearer JWT from Authorization header.
 * Fails fast (500) if JWT_SECRET is not configured — never falls back to a default.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'Server misconfiguration: JWT_SECRET is not set' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, secret) as JwtPayload;
    (req as AuthenticatedRequest).user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Asserts the authenticated user belongs to the org being accessed.
 * Must be called after requireAuth has populated req.user.
 */
export function requireOrgAccess(req: AuthenticatedRequest, res: Response, targetOrgId: number): boolean {
  if (req.user.orgId !== targetOrgId) {
    res.status(403).json({
      error: 'Forbidden: you do not have access to this organization'
    });
    return false;
  }
  return true;
}
