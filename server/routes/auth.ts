import express from 'express';
import { db, getSessionSigningSecret, logAudit } from '../db.ts';
import { getClientIp, requireAuth, type AuthRequest } from '../middleware.ts';
import {
  hashSecret,
  signSessionToken,
  SlidingWindowRateLimiter,
  verifySecret,
} from '../security.ts';

const router = express.Router();
const loginLimiter = new SlidingWindowRateLimiter(8, 15 * 60 * 1000);

router.get('/status', (_req, res) => {
  const adminCount = (
    db.prepare(`
      SELECT COUNT(*) as c FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE r.name IN ('super_admin', 'school_admin')
    `).get() as { c: number }
  ).c;

  const isDev = process.env.NODE_ENV !== 'production';
  let demoAccounts: Array<{
    role: string;
    label: string;
    identifier: string;
    password: string;
    note: string;
  }> = [];

  if (isDev) {
    const devPinsRow = db.prepare("SELECT value FROM school_settings WHERE key = '_dev_demo_pins'").get() as { value: string } | undefined;
    let demoPins: Record<string, string> = {};
    try {
      demoPins = devPinsRow ? JSON.parse(devPinsRow.value) : {};
    } catch {
      demoPins = {};
    }
    demoAccounts = [
      {
        role: 'super_admin',
        label: 'Super Admin (Sample)',
        identifier: 'superadmin@dominionchild.edu.ng',
        password: 'Admin@2026!',
        note: 'Full school, grading, PIN, CMS & audit control',
      },
      {
        role: 'teacher',
        label: 'Science Teacher (Sample)',
        identifier: 't.okafor@dominionchild.edu.ng',
        password: 'Teacher@2026!',
        note: 'Assigned to SS 2 Gold (Chemistry, Physics, Biology)',
      },
      {
        role: 'student',
        label: 'Student Portal (Sample)',
        identifier: 'DCSS/2025/001',
        password: 'Student@2026!',
        note: `Result PIN (2025/2026 Second Term): ${demoPins['DCSS/2025/001'] || 'Issued via Admin'}`,
      },
    ];
  }

  res.json({
    hasAdmin: adminCount > 0,
    isDevDemoEnabled: isDev,
    demoAccounts,
  });
});

// One-time First-Run Admin Claim if no admin exists yet (used on fresh production deployment)
router.post('/setup-admin', (req, res) => {
  const existingAdmins = (
    db.prepare(`
      SELECT COUNT(*) as c FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE r.name IN ('super_admin', 'school_admin')
    `).get() as { c: number }
  ).c;

  if (existingAdmins > 0) {
    res.status(409).json({ error: 'Administrator account already exists.' });
    return;
  }

  const { fullName, email, username, password } = req.body as {
    fullName?: string;
    email?: string;
    username?: string;
    password?: string;
  };

  if (!fullName || !email || !password || password.length < 8) {
    res.status(400).json({ error: 'Full name, valid email, and password (min 8 chars) are required.' });
    return;
  }

  const roleRow = db.prepare("SELECT id FROM roles WHERE name = 'super_admin'").get() as { id: number };
  const cleanUser = (username || email.split('@')[0]).trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();

  const result = db.prepare(`
    INSERT INTO users (email, username, password_hash, full_name, role_id, is_active, is_demo)
    VALUES (?, ?, ?, ?, ?, 1, 0)
  `).run(cleanEmail, cleanUser, hashSecret(password), fullName.trim(), roleRow.id);

  const userId = Number(result.lastInsertRowid);
  const token = signSessionToken(
    { sub: userId, role: 'super_admin', name: fullName.trim() },
    getSessionSigningSecret()
  );

  logAudit(
    { id: userId, name: fullName.trim(), role: 'super_admin' },
    'FIRST_RUN_ADMIN_CLAIMED',
    'user',
    userId,
    { email: cleanEmail },
    getClientIp(req)
  );

  res.status(201).json({
    token,
    user: {
      userId,
      role: 'super_admin',
      fullName: fullName.trim(),
      username: cleanUser,
      email: cleanEmail,
    },
  });
});

router.post('/login', (req, res) => {
  const ip = getClientIp(req);
  const { identifier, password } = req.body as { identifier?: string; password?: string };
  if (!identifier || !password) {
    res.status(400).json({ error: 'Login ID / email and password are required.' });
    return;
  }

  const cleanId = identifier.trim();
  const limiterKey = `${ip}:${cleanId.toLowerCase()}`;
  const check = loginLimiter.check(limiterKey);
  if (!check.allowed) {
    res.status(429).json({
      error: `Too many failed sign-in attempts. Try again in ${check.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const user = db.prepare(`
    SELECT u.id, u.email, u.username, u.password_hash, u.full_name, u.is_active, r.name as role_name
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE LOWER(u.email) = LOWER(?) OR LOWER(u.username) = LOWER(?)
  `).get(cleanId, cleanId) as {
    id: number;
    email: string | null;
    username: string;
    password_hash: string;
    full_name: string;
    is_active: number;
    role_name: 'super_admin' | 'school_admin' | 'teacher' | 'student';
  } | undefined;

  if (!user || !verifySecret(password, user.password_hash)) {
    loginLimiter.recordFailure(limiterKey);
    logAudit(null, 'LOGIN_FAILED', 'auth', cleanId, { reason: 'invalid_credentials' }, ip);
    res.status(401).json({ error: 'Invalid credentials. Please check your ID and password.' });
    return;
  }

  if (user.is_active !== 1) {
    res.status(403).json({ error: 'This account has been deactivated. Contact the school administrator.' });
    return;
  }

  if (user.role_name === 'student') {
    const stu = db.prepare('SELECT is_active FROM students WHERE user_id = ?').get(user.id) as { is_active: number } | undefined;
    if (!stu || stu.is_active !== 1) {
      res.status(403).json({ error: 'Student profile is inactive. Contact the Registrar.' });
      return;
    }
  } else if (user.role_name === 'teacher') {
    const tch = db.prepare('SELECT is_active FROM teachers WHERE user_id = ?').get(user.id) as { is_active: number } | undefined;
    if (!tch || tch.is_active !== 1) {
      res.status(403).json({ error: 'Teacher account is inactive.' });
      return;
    }
  }

  loginLimiter.reset(limiterKey);

  const token = signSessionToken(
    { sub: user.id, role: user.role_name, name: user.full_name },
    getSessionSigningSecret()
  );

  logAudit(
    { id: user.id, name: user.full_name, role: user.role_name },
    'LOGIN_SUCCESS',
    'auth',
    user.id,
    { username: user.username },
    ip
  );

  res.json({
    token,
    user: {
      userId: user.id,
      role: user.role_name,
      fullName: user.full_name,
      username: user.username,
      email: user.email,
    },
  });
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.auth });
});

router.post('/change-password', requireAuth, (req: AuthRequest, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and new password (min 8 chars) are required.' });
    return;
  }
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.auth!.userId) as { password_hash: string } | undefined;
  if (!user || !verifySecret(currentPassword, user.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
    hashSecret(newPassword),
    req.auth!.userId
  );
  logAudit(
    { id: req.auth!.userId, name: req.auth!.fullName, role: req.auth!.role },
    'PASSWORD_CHANGED',
    'user',
    req.auth!.userId,
    {},
    getClientIp(req)
  );
  res.json({ ok: true, message: 'Password updated successfully.' });
});

export default router;
