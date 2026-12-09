import type { NextFunction, Request, Response } from 'express';
import { db, getSessionSigningSecret } from './db.ts';
import { verifySessionToken } from './security.ts';

export interface AuthenticatedUser {
  userId: number;
  role: 'super_admin' | 'school_admin' | 'teacher' | 'student';
  fullName: string;
  username: string;
  email: string | null;
  teacherId: number | null;
  studentId: number | null;
}

export interface AuthRequest extends Request {
  auth?: AuthenticatedUser;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token, getSessionSigningSecret());
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = db.prepare(`
    SELECT u.id, u.username, u.email, u.full_name, u.is_active, r.name as role_name
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(payload.sub) as {
    id: number;
    username: string;
    email: string | null;
    full_name: string;
    is_active: number;
    role_name: AuthenticatedUser['role'];
  } | undefined;

  if (!user || user.is_active !== 1) {
    res.status(401).json({ error: 'Account is inactive or unavailable.' });
    return;
  }

  let teacherId: number | null = null;
  let studentId: number | null = null;

  if (user.role_name === 'teacher') {
    const t = db.prepare('SELECT id, is_active FROM teachers WHERE user_id = ?').get(user.id) as { id: number; is_active: number } | undefined;
    if (!t || t.is_active !== 1) {
      res.status(403).json({ error: 'Teacher profile is inactive.' });
      return;
    }
    teacherId = t.id;
  } else if (user.role_name === 'student') {
    const s = db.prepare('SELECT id, is_active FROM students WHERE user_id = ?').get(user.id) as { id: number; is_active: number } | undefined;
    if (!s || s.is_active !== 1) {
      res.status(403).json({ error: 'Student account is deactivated. Contact the Registrar.' });
      return;
    }
    studentId = s.id;
  }

  req.auth = {
    userId: user.id,
    role: user.role_name,
    fullName: user.full_name,
    username: user.username,
    email: user.email,
    teacherId,
    studentId,
  };
  next();
}

export function requireRoles(...allowed: AuthenticatedUser['role'][]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.auth.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this resource.' });
      return;
    }
    next();
  };
}
