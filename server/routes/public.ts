import express from 'express';
import { db, logAudit } from '../db.ts';
import { getSettingsMap } from '../helpers.ts';
import { getClientIp } from '../middleware.ts';
import { generateReferenceCode } from '../security.ts';

const router = express.Router();

router.get('/site-data', (_req, res) => {
  const settings = getSettingsMap();
  const announcements = db.prepare(`
    SELECT id, title, category, summary, content, image_url, event_date, is_pinned, created_at
    FROM announcements
    WHERE is_published = 1
    ORDER BY is_pinned DESC, event_date DESC, id DESC
  `).all();

  const classes = db.prepare('SELECT id, name, section, level_order FROM classes ORDER BY level_order ASC').all();
  const subjects = db.prepare('SELECT id, code, name, department, is_core FROM subjects ORDER BY department ASC, name ASC').all();
  const sessions = db.prepare('SELECT id, name, is_current FROM academic_sessions ORDER BY name DESC').all();
  const terms = db.prepare('SELECT id, session_id, name, term_order, is_current, resumption_date, next_term_begins FROM terms ORDER BY term_order ASC').all();

  res.json({
    settings,
    announcements,
    classes,
    subjects,
    sessions,
    terms,
  });
});

router.post('/contact', (req, res) => {
  const { fullName, email, phone, subject, message } = req.body as {
    fullName?: string;
    email?: string;
    phone?: string;
    subject?: string;
    message?: string;
  };

  if (!fullName?.trim() || !email?.trim() || !subject?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'Name, email, subject, and message are required.' });
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }

  const info = db.prepare(`
    INSERT INTO contact_inquiries (full_name, email, phone, subject, message)
    VALUES (?, ?, ?, ?, ?)
  `).run(fullName.trim(), email.trim(), (phone || '').trim(), subject.trim(), message.trim());

  logAudit(
    null,
    'PUBLIC_CONTACT_SUBMITTED',
    'contact_inquiry',
    info.lastInsertRowid,
    { email: email.trim(), subject: subject.trim() },
    getClientIp(req)
  );

  res.status(201).json({
    ok: true,
    message: 'Your inquiry has been received by Dominion Child Secondary School. Our administrative desk will reply within one working day.',
  });
});

router.post('/admissions', (req, res) => {
  const {
    applicantName,
    dateOfBirth,
    gender,
    targetClass,
    previousSchool,
    guardianName,
    guardianPhone,
    guardianEmail,
    notes,
  } = req.body as Record<string, string | undefined>;

  if (
    !applicantName?.trim() ||
    !dateOfBirth?.trim() ||
    !gender?.trim() ||
    !targetClass?.trim() ||
    !previousSchool?.trim() ||
    !guardianName?.trim() ||
    !guardianPhone?.trim() ||
    !guardianEmail?.trim()
  ) {
    res.status(400).json({ error: 'All required candidate and guardian details must be completed.' });
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail.trim())) {
    res.status(400).json({ error: 'Please enter a valid guardian email address.' });
    return;
  }

  const referenceCode = generateReferenceCode('ADM');
  const info = db.prepare(`
    INSERT INTO admissions_applications
    (reference_code, applicant_name, date_of_birth, gender, target_class, previous_school, guardian_name, guardian_phone, guardian_email, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    referenceCode,
    applicantName.trim(),
    dateOfBirth.trim(),
    gender.trim(),
    targetClass.trim(),
    previousSchool.trim(),
    guardianName.trim(),
    guardianPhone.trim(),
    guardianEmail.trim(),
    (notes || '').trim()
  );

  logAudit(
    null,
    'ADMISSION_APPLICATION_SUBMITTED',
    'admission_application',
    info.lastInsertRowid,
    { referenceCode, targetClass: targetClass.trim() },
    getClientIp(req)
  );

  res.status(201).json({
    ok: true,
    referenceCode,
    message: `Application submitted successfully. Reference Code: ${referenceCode}`,
  });
});

export default router;
