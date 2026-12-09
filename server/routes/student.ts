import express from 'express';
import { db, logAudit } from '../db.ts';
import { buildStudentReportSheet } from '../helpers.ts';
import { getClientIp, requireAuth, requireRoles, type AuthRequest } from '../middleware.ts';
import { SlidingWindowRateLimiter, verifySecret } from '../security.ts';

const router = express.Router();
router.use(requireAuth, requireRoles('student'));

const pinStudentLimiter = new SlidingWindowRateLimiter(5, 15 * 60 * 1000);
const pinIpLimiter = new SlidingWindowRateLimiter(15, 15 * 60 * 1000);

router.get('/profile', (req: AuthRequest, res) => {
  const studentId = req.auth!.studentId!;
  const student = db.prepare(`
    SELECT s.id, s.admission_number, s.first_name, s.last_name, s.middle_name, s.gender,
           s.date_of_birth, s.passport_url, s.guardian_name, s.guardian_phone, s.address
    FROM students s
    WHERE s.id = ? AND s.is_active = 1
  `).get(studentId);

  if (!student) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }

  const enrollments = db.prepare(`
    SELECT se.session_id, se.term_id, ses.name as session_name, t.name as term_name,
           c.name as class_name, ca.name as arm_name
    FROM student_enrollments se
    JOIN academic_sessions ses ON ses.id = se.session_id
    JOIN terms t ON t.id = se.term_id
    JOIN class_arms ca ON ca.id = se.class_arm_id
    JOIN classes c ON c.id = ca.class_id
    WHERE se.student_id = ?
    ORDER BY ses.name DESC, t.term_order DESC
  `).all(studentId);

  const sessions = db.prepare('SELECT id, name, is_current FROM academic_sessions ORDER BY name DESC').all();
  const terms = db.prepare('SELECT id, session_id, name, term_order, is_current FROM terms ORDER BY term_order ASC').all();

  res.json({ student, enrollments, sessions, terms });
});

// Secure Result Checking: derives student identity strictly from verified auth token,
// enforces admission-number ownership match, verifies scrypt-hashed PIN, enforces usage/expiry,
// and blocks brute-force attacks with sliding-window rate limiting.
router.post('/check-result', (req: AuthRequest, res) => {
  const ip = getClientIp(req);
  const studentId = req.auth!.studentId!;

  const ipStatus = pinIpLimiter.check(ip);
  if (!ipStatus.allowed) {
    res.status(429).json({
      error: `Too many result-checking attempts from this network. Try again in ${ipStatus.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const stuKey = `${ip}:${studentId}`;
  const stuStatus = pinStudentLimiter.check(stuKey);
  if (!stuStatus.allowed) {
    res.status(429).json({
      error: `PIN verification temporarily locked due to repeated failures. Retry in ${stuStatus.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const { admissionNumber, pin, sessionId, termId } = req.body as {
    admissionNumber?: string;
    pin?: string;
    sessionId?: number;
    termId?: number;
  };

  if (!admissionNumber?.trim() || !pin?.trim() || !sessionId || !termId) {
    res.status(400).json({ error: 'Admission number, Result PIN, academic session, and term are required.' });
    return;
  }

  const authStudent = db.prepare('SELECT id, admission_number, first_name, last_name, is_active FROM students WHERE id = ?').get(studentId) as {
    id: number;
    admission_number: string;
    first_name: string;
    last_name: string;
    is_active: number;
  } | undefined;

  if (!authStudent || authStudent.is_active !== 1) {
    res.status(403).json({ error: 'Student account is inactive.' });
    return;
  }

  // CRITICAL SECURITY CHECK: Prevent cross-student access even if someone tampers with the admission number
  if (admissionNumber.trim().toUpperCase() !== authStudent.admission_number.toUpperCase()) {
    pinStudentLimiter.recordFailure(stuKey);
    pinIpLimiter.recordFailure(ip);
    logAudit(
      { id: req.auth!.userId, name: req.auth!.fullName, role: 'student' },
      'CROSS_STUDENT_ACCESS_BLOCKED',
      'security',
      studentId,
      { attemptedAdmissionNumber: admissionNumber.trim() },
      ip
    );
    res.status(403).json({ error: 'Admission number does not match your authenticated student account.' });
    return;
  }

  const cleanPin = pin.trim().toUpperCase();
  const pinRows = db.prepare(`
    SELECT * FROM result_checking_pins
    WHERE student_id = ? AND session_id = ? AND term_id = ? AND is_active = 1
    ORDER BY id DESC
  `).all(studentId, Number(sessionId), Number(termId)) as Array<{
    id: number;
    pin_hash: string;
    max_uses: number;
    uses_count: number;
    expires_at: string;
  }>;

  const matchedPin = pinRows.find((row) => verifySecret(cleanPin, row.pin_hash));
  if (!matchedPin) {
    pinStudentLimiter.recordFailure(stuKey);
    pinIpLimiter.recordFailure(ip);
    logAudit(
      { id: req.auth!.userId, name: req.auth!.fullName, role: 'student' },
      'RESULT_PIN_FAILED',
      'result_checking_pins',
      studentId,
      { sessionId, termId },
      ip
    );
    res.status(403).json({ error: 'Invalid Result-Checking PIN for the selected academic session and term.' });
    return;
  }

  if (new Date(matchedPin.expires_at).getTime() < Date.now()) {
    res.status(403).json({ error: 'This Result-Checking PIN has expired. Please obtain a new PIN from the School Bursary.' });
    return;
  }

  if (matchedPin.uses_count >= matchedPin.max_uses) {
    res.status(403).json({ error: `This PIN has reached its maximum usage limit (${matchedPin.max_uses}/${matchedPin.max_uses}).` });
    return;
  }

  const report = buildStudentReportSheet(studentId, Number(sessionId), Number(termId), true);
  if (!report || report.results.length === 0) {
    res.status(404).json({
      error: 'No published results are available yet for this session and term. Your PIN usage was not deducted.',
    });
    return;
  }

  db.prepare('UPDATE result_checking_pins SET uses_count = uses_count + 1 WHERE id = ?').run(matchedPin.id);
  pinStudentLimiter.reset(stuKey);

  logAudit(
    { id: req.auth!.userId, name: req.auth!.fullName, role: 'student' },
    'RESULT_CHECKED_SUCCESS',
    'result_checking_pins',
    matchedPin.id,
    { sessionId, termId, usesAfter: matchedPin.uses_count + 1, maxUses: matchedPin.max_uses },
    ip
  );

  res.json({
    report,
    pinStatus: {
      usesCount: matchedPin.uses_count + 1,
      maxUses: matchedPin.max_uses,
      expiresAt: matchedPin.expires_at,
    },
  });
});

export default router;
