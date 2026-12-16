import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from './prisma.js';

const AUTH_SECRET = process.env.AUTH_SECRET || 'freshmarket-usa-demo-secret-2026';

export function hashPassword(plain: string): string {
  const salt = 'fm-us-salt-v1';
  return crypto.scryptSync(plain, salt, 32).toString('hex');
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  if (!storedHash) return false;
  const computed = hashPassword(plain);
  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(storedHash));
}

export interface AuthTokenPayload {
  userId: string;
  email: string;
  name: string;
  role: string;
  exp: number;
}

export function signAuthToken(user: { id: string; email: string; name: string; role: string }): string {
  const payload: AuthTokenPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Date.now() + 24 * 60 * 60 * 1000, // 24h
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const expected = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthedRequest extends Request {
  authUser?: AuthTokenPayload;
}

export function attachAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const payload = verifyAuthToken(header.slice(7));
    if (payload) req.authUser = payload;
  }
  next();
}

export function requireRoles(...roles: string[]) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (roles.length > 0 && !roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: `Forbidden: requires role ${roles.join(' or ')}` });
    }
    const dbUser = await prisma.user.findUnique({ where: { id: req.authUser.userId } });
    if (!dbUser || !dbUser.active) {
      return res.status(401).json({ error: 'Account disabled' });
    }
    next();
  };
}
