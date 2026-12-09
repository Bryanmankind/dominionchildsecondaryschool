import express from 'express';
import { db, logAudit } from '../db.ts';
import {
  buildStudentReportSheet,
  computeGradeFromScale,
  getAssessmentLimits,
  getSettingsMap,
} from '../helpers.ts';
import { getClientIp, requireAuth, requireRoles, type AuthRequest } from '../middleware.ts';
import { generateSecurePin, hashSecret, isValidImageUrlOrDataUri } from '../security.ts';

const router = express.Router();
router.use(requireAuth, requireRoles('super_admin', 'school_admin'));

function actorFrom(req: AuthRequest) {
  return { id: req.auth!.userId, name: req.auth!.fullName, role: req.auth!.role };
}

router.get('/overview', (_req, res) => {
  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students WHERE is_active = 1').get() as { c: number }).c;
  const demoStudents = (db.prepare('SELECT COUNT(*) as c FROM students WHERE is_demo = 1').get() as { c: number }).c;
  const totalTeachers = (db.prepare('SELECT COUNT(*) as c FROM teachers WHERE is_active = 1').get() as { c: number }).c;
  const pendingApprovals = (db.prepare("SELECT COUNT(*) as c FROM results WHERE status = 'submitted'").get() as { c: number }).c;
  const publishedResults = (db.prepare("SELECT COUNT(*) as c FROM results WHERE status = 'published'").get() as { c: number }).c;
  const activePins = (db.prepare('SELECT COUNT(*) as c FROM result_checking_pins WHERE is_active = 1 AND uses_count < max_uses').get() as { c: number }).c;
  const newInquiries = (db.prepare("SELECT COUNT(*) as c FROM contact_inquiries WHERE status = 'new'").get() as { c: number }).c;
  const pendingAdmissions = (db.prepare("SELECT COUNT(*) as c FROM admissions_applications WHERE status = 'pending'").get() as { c: number }).c;

  const currentSession = db.prepare('SELECT id, name FROM academic_sessions WHERE is_current = 1').get();
  const currentTerm = db.prepare('SELECT id, name FROM terms WHERE is_current = 1').get();

  res.json({
    metrics: {
      totalStudents,
      demoStudents,
      totalTeachers,
      pendingApprovals,
      publishedResults,
      activePins,
      newInquiries,
      pendingAdmissions,
    },
    currentSession,
    currentTerm,
  });
});

// ==================== ACADEMIC STRUCTURE ====================
router.get('/structure', (_req, res) => {
  const sessions = db.prepare('SELECT * FROM academic_sessions ORDER BY name DESC').all();
  const terms = db.prepare('SELECT * FROM terms ORDER BY session_id DESC, term_order ASC').all();
  const classes = db.prepare('SELECT * FROM classes ORDER BY level_order ASC').all();
  const classArms = db.prepare(`
    SELECT ca.*, c.name as class_name, c.section, c.level_order
    FROM class_arms ca
    JOIN classes c ON c.id = ca.class_id
    ORDER BY c.level_order ASC, ca.name ASC
  `).all();
  const subjects = db.prepare('SELECT * FROM subjects ORDER BY department ASC, name ASC').all();
  const assessments = db.prepare('SELECT * FROM assessments ORDER BY weight_order ASC').all();
  const gradingScales = db.prepare('SELECT * FROM grading_scales ORDER BY sort_order ASC').all();

  res.json({ sessions, terms, classes, classArms, subjects, assessments, gradingScales });
});

router.post('/sessions', (req: AuthRequest, res) => {
  const { name, setCurrent } = req.body as { name?: string; setCurrent?: boolean };
  if (!name?.trim()) {
    res.status(400).json({ error: 'Academic session name (e.g., 2026/2027) is required.' });
    return;
  }
  try {
    db.exec('BEGIN');
    if (setCurrent) {
      db.prepare('UPDATE academic_sessions SET is_current = 0').run();
    }
    const r = db.prepare('INSERT INTO academic_sessions (name, is_current) VALUES (?, ?)').run(name.trim(), setCurrent ? 1 : 0);
    const sessionId = Number(r.lastInsertRowid);
    const insTerm = db.prepare('INSERT INTO terms (session_id, name, term_order, is_current) VALUES (?, ?, ?, ?)');
    insTerm.run(sessionId, 'First Term', 1, setCurrent ? 1 : 0);
    insTerm.run(sessionId, 'Second Term', 2, 0);
    insTerm.run(sessionId, 'Third Term', 3, 0);
    if (setCurrent) {
      db.prepare('UPDATE terms SET is_current = 0 WHERE session_id != ?').run(sessionId);
    }
    db.exec('COMMIT');
    logAudit(actorFrom(req), 'SESSION_CREATED', 'academic_session', sessionId, { name: name.trim(), setCurrent }, getClientIp(req));
    res.status(201).json({ ok: true, id: sessionId });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message?.includes('UNIQUE') ? 'Session already exists.' : 'Failed to create session.' });
  }
});

router.patch('/terms/:id/activate', (req: AuthRequest, res) => {
  const termId = Number(req.params.id);
  const term = db.prepare('SELECT id, session_id, name FROM terms WHERE id = ?').get(termId) as { id: number; session_id: number; name: string } | undefined;
  if (!term) {
    res.status(404).json({ error: 'Term not found.' });
    return;
  }
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE academic_sessions SET is_current = 0').run();
    db.prepare('UPDATE academic_sessions SET is_current = 1 WHERE id = ?').run(term.session_id);
    db.prepare('UPDATE terms SET is_current = 0').run();
    db.prepare('UPDATE terms SET is_current = 1 WHERE id = ?').run(termId);
    db.exec('COMMIT');
    logAudit(actorFrom(req), 'ACTIVE_TERM_CHANGED', 'term', termId, { termName: term.name }, getClientIp(req));
    res.json({ ok: true });
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Failed to activate term.' });
  }
});

router.post('/class-arms', (req: AuthRequest, res) => {
  const { classId, name, capacity } = req.body as { classId?: number; name?: string; capacity?: number };
  if (!classId || !name?.trim()) {
    res.status(400).json({ error: 'Class and arm name are required.' });
    return;
  }
  try {
    const r = db.prepare('INSERT INTO class_arms (class_id, name, capacity) VALUES (?, ?, ?)').run(classId, name.trim(), capacity || 35);
    logAudit(actorFrom(req), 'CLASS_ARM_CREATED', 'class_arm', r.lastInsertRowid, { classId, name: name.trim() }, getClientIp(req));
    res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message?.includes('UNIQUE') ? 'This arm already exists for the selected class.' : 'Failed to create arm.' });
  }
});

router.post('/subjects', (req: AuthRequest, res) => {
  const { code, name, department, isCore } = req.body as { code?: string; name?: string; department?: string; isCore?: boolean };
  if (!code?.trim() || !name?.trim() || !department?.trim()) {
    res.status(400).json({ error: 'Subject code, name, and department are required.' });
    return;
  }
  try {
    const r = db.prepare('INSERT INTO subjects (code, name, department, is_core) VALUES (?, ?, ?, ?)').run(
      code.trim().toUpperCase(),
      name.trim(),
      department.trim(),
      isCore ? 1 : 0
    );
    logAudit(actorFrom(req), 'SUBJECT_CREATED', 'subject', r.lastInsertRowid, { code: code.trim().toUpperCase(), name: name.trim() }, getClientIp(req));
    res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message?.includes('UNIQUE') ? 'Subject code or name already exists.' : 'Failed to create subject.' });
  }
});

router.put('/grading', (req: AuthRequest, res) => {
  const { maxCa, maxExam, scales } = req.body as {
    maxCa?: number;
    maxExam?: number;
    scales?: Array<{ min_score: number; max_score: number; grade: string; description: string; remark: string }>;
  };

  if (!maxCa || !maxExam || maxCa <= 0 || maxExam <= 0 || maxCa + maxExam !== 100) {
    res.status(400).json({ error: 'Continuous Assessment and Exam max scores must be positive and sum to 100.' });
    return;
  }
  if (!Array.isArray(scales) || scales.length === 0) {
    res.status(400).json({ error: 'At least one grading scale band is required.' });
    return;
  }

  db.exec('BEGIN');
  try {
    db.prepare("UPDATE assessments SET max_score = ? WHERE code = 'CA'").run(maxCa);
    db.prepare("UPDATE assessments SET max_score = ? WHERE code = 'EXAM'").run(maxExam);
    db.prepare('DELETE FROM grading_scales').run();
    const ins = db.prepare('INSERT INTO grading_scales (min_score, max_score, grade, description, remark, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    scales.forEach((s, idx) => {
      ins.run(Number(s.min_score), Number(s.max_score), s.grade.trim(), s.description.trim(), s.remark.trim(), idx + 1);
    });
    db.exec('COMMIT');
    logAudit(actorFrom(req), 'GRADING_SYSTEM_UPDATED', 'grading_scales', 'global', { maxCa, maxExam, bandCount: scales.length }, getClientIp(req));
    res.json({ ok: true });
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Failed to update grading configuration.' });
  }
});

// ==================== STUDENTS ====================
router.get('/students', (req, res) => {
  const sessionId = Number(req.query.sessionId || 0);
  const termId = Number(req.query.termId || 0);
  const search = String(req.query.search || '').trim().toLowerCase();

  let students = db.prepare(`
    SELECT s.*, u.email as login_email, u.username, u.is_active as user_active
    FROM students s
    JOIN users u ON u.id = s.user_id
    ORDER BY s.created_at DESC, s.id DESC
  `).all() as Array<Record<string, any>>;

  if (search) {
    students = students.filter(
      (s) =>
        s.admission_number.toLowerCase().includes(search) ||
        `${s.first_name} ${s.last_name}`.toLowerCase().includes(search) ||
        s.guardian_name.toLowerCase().includes(search)
    );
  }

  // Attach current or selected enrollment
  let effSessionId = sessionId;
  let effTermId = termId;
  if (!effSessionId || !effTermId) {
    const currTerm = db.prepare('SELECT id, session_id FROM terms WHERE is_current = 1').get() as { id: number; session_id: number } | undefined;
    if (currTerm) {
      effSessionId = currTerm.session_id;
      effTermId = currTerm.id;
    }
  }

  const enrollments = effSessionId && effTermId
    ? (db.prepare(`
        SELECT se.student_id, se.class_arm_id, ca.name as arm_name, c.name as class_name
        FROM student_enrollments se
        JOIN class_arms ca ON ca.id = se.class_arm_id
        JOIN classes c ON c.id = ca.class_id
        WHERE se.session_id = ? AND se.term_id = ?
      `).all(effSessionId, effTermId) as Array<{ student_id: number; class_arm_id: number; arm_name: string; class_name: string }>)
    : [];

  const enrollMap = new Map(enrollments.map((e) => [e.student_id, e]));
  const enriched = students.map((s) => ({
    ...s,
    enrollment: enrollMap.get(s.id) || null,
  }));

  res.json({ students: enriched, sessionId: effSessionId, termId: effTermId });
});

router.post('/students', (req: AuthRequest, res) => {
  const {
    admissionNumber,
    firstName,
    lastName,
    middleName,
    gender,
    dateOfBirth,
    passportUrl,
    guardianName,
    guardianPhone,
    guardianEmail,
    address,
    password,
    classArmId,
    sessionId,
    termId,
  } = req.body as Record<string, any>;

  if (!admissionNumber?.trim() || !firstName?.trim() || !lastName?.trim() || !gender || !guardianName?.trim() || !guardianPhone?.trim() || !password) {
    res.status(400).json({ error: 'Admission number, name, gender, guardian details, and initial password are required.' });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: 'Initial student password must be at least 6 characters.' });
    return;
  }
  if (!isValidImageUrlOrDataUri(passportUrl)) {
    res.status(400).json({ error: 'Invalid passport photograph format. Use PNG, JPEG, or WebP (max 1.5MB).' });
    return;
  }

  const adm = admissionNumber.trim().toUpperCase();
  const roleRow = db.prepare("SELECT id FROM roles WHERE name = 'student'").get() as { id: number };
  const fullName = `${firstName.trim()} ${middleName ? middleName.trim() + ' ' : ''}${lastName.trim()}`;

  db.exec('BEGIN');
  try {
    const userRes = db.prepare(`
      INSERT INTO users (email, username, password_hash, full_name, role_id, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, 1, 0)
    `).run(
      guardianEmail?.trim() ? `${adm.toLowerCase().replace(/[^a-z0-9]/g, '.')}@student.dominionchild.edu.ng` : null,
      adm,
      hashSecret(String(password)),
      fullName,
      roleRow.id
    );
    const userId = Number(userRes.lastInsertRowid);

    const stuRes = db.prepare(`
      INSERT INTO students (user_id, admission_number, first_name, last_name, middle_name, gender, date_of_birth, passport_url, guardian_name, guardian_phone, guardian_email, address, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
    `).run(
      userId,
      adm,
      firstName.trim(),
      lastName.trim(),
      (middleName || '').trim(),
      gender,
      dateOfBirth || '',
      passportUrl || '',
      guardianName.trim(),
      guardianPhone.trim(),
      (guardianEmail || '').trim(),
      (address || '').trim()
    );
    const studentId = Number(stuRes.lastInsertRowid);

    if (classArmId && sessionId && termId) {
      db.prepare(`
        INSERT INTO student_enrollments (student_id, class_arm_id, session_id, term_id)
        VALUES (?, ?, ?, ?)
      `).run(studentId, Number(classArmId), Number(sessionId), Number(termId));
    }

    db.exec('COMMIT');
    logAudit(actorFrom(req), 'STUDENT_CREATED', 'student', studentId, { admissionNumber: adm, fullName }, getClientIp(req));
    res.status(201).json({ ok: true, id: studentId });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({
      error: err?.message?.includes('UNIQUE')
        ? 'A student with this admission number already exists.'
        : 'Failed to create student record.',
    });
  }
});

router.patch('/students/:id', (req: AuthRequest, res) => {
  const studentId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, any> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const {
    firstName,
    lastName,
    middleName,
    gender,
    dateOfBirth,
    passportUrl,
    guardianName,
    guardianPhone,
    guardianEmail,
    address,
    isActive,
    resetPassword,
    classArmId,
    sessionId,
    termId,
  } = req.body as Record<string, any>;

  if (passportUrl !== undefined && !isValidImageUrlOrDataUri(passportUrl)) {
    res.status(400).json({ error: 'Invalid passport photo format.' });
    return;
  }

  db.exec('BEGIN');
  try {
    const newFirst = firstName?.trim() || existing.first_name;
    const newLast = lastName?.trim() || existing.last_name;
    const newMid = middleName !== undefined ? String(middleName).trim() : existing.middle_name;
    const activeVal = typeof isActive === 'boolean' ? (isActive ? 1 : 0) : existing.is_active;

    db.prepare(`
      UPDATE students
      SET first_name = ?, last_name = ?, middle_name = ?, gender = ?, date_of_birth = ?,
          passport_url = ?, guardian_name = ?, guardian_phone = ?, guardian_email = ?,
          address = ?, is_active = ?
      WHERE id = ?
    `).run(
      newFirst,
      newLast,
      newMid,
      gender || existing.gender,
      dateOfBirth !== undefined ? dateOfBirth : existing.date_of_birth,
      passportUrl !== undefined ? passportUrl : existing.passport_url,
      guardianName?.trim() || existing.guardian_name,
      guardianPhone?.trim() || existing.guardian_phone,
      guardianEmail !== undefined ? String(guardianEmail).trim() : existing.guardian_email,
      address !== undefined ? String(address).trim() : existing.address,
      activeVal,
      studentId
    );

    const fullName = `${newFirst} ${newMid ? newMid + ' ' : ''}${newLast}`;
    db.prepare("UPDATE users SET full_name = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?").run(
      fullName,
      activeVal,
      existing.user_id
    );

    if (resetPassword && String(resetPassword).length >= 6) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashSecret(String(resetPassword)), existing.user_id);
    }

    if (classArmId && sessionId && termId) {
      db.prepare(`
        INSERT INTO student_enrollments (student_id, class_arm_id, session_id, term_id)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(student_id, session_id, term_id) DO UPDATE SET class_arm_id = excluded.class_arm_id
      `).run(studentId, Number(classArmId), Number(sessionId), Number(termId));
    }

    db.exec('COMMIT');
    logAudit(actorFrom(req), 'STUDENT_UPDATED', 'student', studentId, { isActive: activeVal, classArmId }, getClientIp(req));
    res.json({ ok: true });
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Failed to update student record.' });
  }
});

// ==================== TEACHERS & ASSIGNMENTS ====================
router.get('/teachers', (_req, res) => {
  const teachers = db.prepare(`
    SELECT t.*, u.email, u.username, u.is_active as user_active
    FROM teachers t
    JOIN users u ON u.id = t.user_id
    ORDER BY t.created_at DESC
  `).all();

  const assignments = db.prepare(`
    SELECT tsa.*, s.name as subject_name, s.code as subject_code,
           ca.name as arm_name, c.name as class_name, ses.name as session_name
    FROM teacher_subject_assignments tsa
    JOIN subjects s ON s.id = tsa.subject_id
    JOIN class_arms ca ON ca.id = tsa.class_arm_id
    JOIN classes c ON c.id = ca.class_id
    JOIN academic_sessions ses ON ses.id = tsa.session_id
    ORDER BY ses.name DESC, c.level_order ASC, s.name ASC
  `).all();

  res.json({ teachers, assignments });
});

router.post('/teachers', (req: AuthRequest, res) => {
  const { staffId, firstName, lastName, email, phone, department, qualification, password } = req.body as Record<string, string | undefined>;
  if (!staffId?.trim() || !firstName?.trim() || !lastName?.trim() || !email?.trim() || !phone?.trim() || !department?.trim() || !password) {
    res.status(400).json({ error: 'Staff ID, full name, email, phone, department, and password are required.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  const roleRow = db.prepare("SELECT id FROM roles WHERE name = 'teacher'").get() as { id: number };
  const fullName = `${firstName.trim()} ${lastName.trim()}`;

  db.exec('BEGIN');
  try {
    const uRes = db.prepare(`
      INSERT INTO users (email, username, password_hash, full_name, role_id, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, 1, 0)
    `).run(email.trim().toLowerCase(), staffId.trim().toUpperCase(), hashSecret(password), fullName, roleRow.id);

    const tRes = db.prepare(`
      INSERT INTO teachers (user_id, staff_id, first_name, last_name, phone, department, qualification, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)
    `).run(
      Number(uRes.lastInsertRowid),
      staffId.trim().toUpperCase(),
      firstName.trim(),
      lastName.trim(),
      phone.trim(),
      department.trim(),
      (qualification || '').trim()
    );

    db.exec('COMMIT');
    logAudit(actorFrom(req), 'TEACHER_CREATED', 'teacher', tRes.lastInsertRowid, { staffId: staffId.trim().toUpperCase(), fullName }, getClientIp(req));
    res.status(201).json({ ok: true, id: Number(tRes.lastInsertRowid) });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message?.includes('UNIQUE') ? 'Staff ID or email already exists.' : 'Failed to register teacher.' });
  }
});

router.patch('/teachers/:id/toggle', (req: AuthRequest, res) => {
  const teacherId = Number(req.params.id);
  const t = db.prepare('SELECT id, user_id, is_active FROM teachers WHERE id = ?').get(teacherId) as { id: number; user_id: number; is_active: number } | undefined;
  if (!t) {
    res.status(404).json({ error: 'Teacher not found.' });
    return;
  }
  const nextActive = t.is_active === 1 ? 0 : 1;
  db.prepare('UPDATE teachers SET is_active = ? WHERE id = ?').run(nextActive, teacherId);
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(nextActive, t.user_id);
  logAudit(actorFrom(req), 'TEACHER_STATUS_CHANGED', 'teacher', teacherId, { isActive: nextActive === 1 }, getClientIp(req));
  res.json({ ok: true, isActive: nextActive === 1 });
});

router.patch('/teachers/:id/reset-password', (req: AuthRequest, res) => {
  const teacherId = Number(req.params.id);
  const { newPassword } = req.body as { newPassword?: string };
  if (!newPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  const t = db.prepare('SELECT id, user_id, staff_id FROM teachers WHERE id = ?').get(teacherId) as { id: number; user_id: number; staff_id: string } | undefined;
  if (!t) {
    res.status(404).json({ error: 'Teacher not found.' });
    return;
  }
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hashSecret(newPassword), t.user_id);
  logAudit(actorFrom(req), 'TEACHER_PASSWORD_RESET', 'teacher', teacherId, { staffId: t.staff_id }, getClientIp(req));
  res.json({ ok: true });
});

router.post('/assignments', (req: AuthRequest, res) => {
  const { teacherId, subjectId, classArmId, sessionId, isClassTeacher } = req.body as {
    teacherId?: number;
    subjectId?: number;
    classArmId?: number;
    sessionId?: number;
    isClassTeacher?: boolean;
  };
  if (!teacherId || !subjectId || !classArmId || !sessionId) {
    res.status(400).json({ error: 'Teacher, subject, class arm, and session are required.' });
    return;
  }
  try {
    const r = db.prepare(`
      INSERT INTO teacher_subject_assignments (teacher_id, subject_id, class_arm_id, session_id, is_class_teacher)
      VALUES (?, ?, ?, ?, ?)
    `).run(teacherId, subjectId, classArmId, sessionId, isClassTeacher ? 1 : 0);
    logAudit(actorFrom(req), 'TEACHER_ASSIGNED', 'assignment', r.lastInsertRowid, { teacherId, subjectId, classArmId, sessionId }, getClientIp(req));
    res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message?.includes('UNIQUE') ? 'This assignment already exists.' : 'Failed to assign subject.' });
  }
});

router.delete('/assignments/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM teacher_subject_assignments WHERE id = ?').run(id);
  logAudit(actorFrom(req), 'TEACHER_ASSIGNMENT_REMOVED', 'assignment', id, {}, getClientIp(req));
  res.json({ ok: true });
});

// ==================== RESULTS MANAGEMENT & REPORTS ====================
router.get('/results', (req, res) => {
  const sessionId = Number(req.query.sessionId || 0);
  const termId = Number(req.query.termId || 0);
  const classArmId = Number(req.query.classArmId || 0);
  const subjectId = Number(req.query.subjectId || 0);
  const status = String(req.query.status || '').trim();

  const clauses: string[] = ['1=1'];
  const params: Array<string | number> = [];

  if (sessionId) {
    clauses.push('r.session_id = ?');
    params.push(sessionId);
  }
  if (termId) {
    clauses.push('r.term_id = ?');
    params.push(termId);
  }
  if (classArmId) {
    clauses.push('r.class_arm_id = ?');
    params.push(classArmId);
  }
  if (subjectId) {
    clauses.push('r.subject_id = ?');
    params.push(subjectId);
  }
  if (status) {
    clauses.push('r.status = ?');
    params.push(status);
  }

  const rows = db.prepare(`
    SELECT r.*, s.admission_number, s.first_name, s.last_name,
           sub.name as subject_name, sub.code as subject_code,
           ca.name as arm_name, c.name as class_name,
           ses.name as session_name, t.name as term_name,
           tch.first_name as teacher_first_name, tch.last_name as teacher_last_name
    FROM results r
    JOIN students s ON s.id = r.student_id
    JOIN subjects sub ON sub.id = r.subject_id
    JOIN class_arms ca ON ca.id = r.class_arm_id
    JOIN classes c ON c.id = ca.class_id
    JOIN academic_sessions ses ON ses.id = r.session_id
    JOIN terms t ON t.id = r.term_id
    LEFT JOIN teachers tch ON tch.id = r.teacher_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY c.level_order ASC, ca.name ASC, s.last_name ASC, sub.name ASC
  `).all(...params);

  res.json({ results: rows, limits: getAssessmentLimits() });
});

router.post('/results/transition', (req: AuthRequest, res) => {
  const { resultIds, action } = req.body as { resultIds?: number[]; action?: 'approve' | 'publish' | 'reopen' };
  if (!Array.isArray(resultIds) || resultIds.length === 0 || !action) {
    res.status(400).json({ error: 'Select at least one result and a valid workflow action.' });
    return;
  }

  const placeholders = resultIds.map(() => '?').join(',');
  if (action === 'approve') {
    db.prepare(`
      UPDATE results
      SET status = 'approved', approved_by = ?, approved_at = datetime('now'), updated_at = datetime('now')
      WHERE id IN (${placeholders}) AND status IN ('draft', 'submitted')
    `).run(req.auth!.userId, ...resultIds);
    logAudit(actorFrom(req), 'RESULTS_APPROVED', 'results', resultIds.join(','), { count: resultIds.length }, getClientIp(req));
  } else if (action === 'publish') {
    db.prepare(`
      UPDATE results
      SET status = 'published',
          approved_by = COALESCE(approved_by, ?),
          approved_at = COALESCE(approved_at, datetime('now')),
          published_at = datetime('now'),
          updated_at = datetime('now')
      WHERE id IN (${placeholders}) AND status IN ('submitted', 'approved')
    `).run(req.auth!.userId, ...resultIds);
    logAudit(actorFrom(req), 'RESULTS_PUBLISHED', 'results', resultIds.join(','), { count: resultIds.length }, getClientIp(req));
  } else if (action === 'reopen') {
    db.prepare(`
      UPDATE results
      SET status = 'draft', updated_at = datetime('now')
      WHERE id IN (${placeholders})
    `).run(...resultIds);
    logAudit(actorFrom(req), 'RESULTS_REOPENED', 'results', resultIds.join(','), { count: resultIds.length }, getClientIp(req));
  } else {
    res.status(400).json({ error: 'Unsupported transition action.' });
    return;
  }

  res.json({ ok: true });
});

router.put('/results/:id', (req: AuthRequest, res) => {
  const resultId = Number(req.params.id);
  const { caScore, examScore } = req.body as { caScore?: number; examScore?: number };
  const limits = getAssessmentLimits();
  const ca = Number(caScore);
  const exam = Number(examScore);

  if (Number.isNaN(ca) || Number.isNaN(exam) || ca < 0 || ca > limits.maxCa || exam < 0 || exam > limits.maxExam) {
    res.status(400).json({ error: `Scores must be between 0–${limits.maxCa} (CA) and 0–${limits.maxExam} (Exam).` });
    return;
  }

  const total = Math.round((ca + exam) * 100) / 100;
  const g = computeGradeFromScale(total);

  db.prepare(`
    UPDATE results
    SET ca_score = ?, exam_score = ?, total_score = ?, grade = ?, remark = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(ca, exam, total, g.grade, g.remark, resultId);

  logAudit(actorFrom(req), 'ADMIN_RESULT_EDITED', 'result', resultId, { ca, exam, total, grade: g.grade }, getClientIp(req));
  res.json({ ok: true, total, grade: g.grade, remark: g.remark });
});

router.put('/results/comment', (req: AuthRequest, res) => {
  const {
    studentId,
    sessionId,
    termId,
    classTeacherComment,
    principalComment,
    attendancePresent,
    attendanceTotal,
    promotionStatus,
  } = req.body as Record<string, any>;

  if (!studentId || !sessionId || !termId) {
    res.status(400).json({ error: 'Student, session, and term are required.' });
    return;
  }

  db.prepare(`
    INSERT INTO result_comments
      (student_id, session_id, term_id, class_teacher_comment, principal_comment, attendance_present, attendance_total, promotion_status, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(student_id, session_id, term_id) DO UPDATE SET
      class_teacher_comment = COALESCE(excluded.class_teacher_comment, result_comments.class_teacher_comment),
      principal_comment = COALESCE(excluded.principal_comment, result_comments.principal_comment),
      attendance_present = COALESCE(excluded.attendance_present, result_comments.attendance_present),
      attendance_total = COALESCE(excluded.attendance_total, result_comments.attendance_total),
      promotion_status = COALESCE(excluded.promotion_status, result_comments.promotion_status),
      updated_by = excluded.updated_by,
      updated_at = datetime('now')
  `).run(
    Number(studentId),
    Number(sessionId),
    Number(termId),
    classTeacherComment ?? '',
    principalComment ?? '',
    Number(attendancePresent ?? 0),
    Number(attendanceTotal ?? 60),
    promotionStatus ?? '',
    req.auth!.userId
  );

  logAudit(actorFrom(req), 'RESULT_COMMENT_UPDATED', 'result_comment', `${studentId}:${sessionId}:${termId}`, { promotionStatus }, getClientIp(req));
  res.json({ ok: true });
});

router.get('/report-sheet/:studentId', (req, res) => {
  const studentId = Number(req.params.studentId);
  const sessionId = Number(req.query.sessionId);
  const termId = Number(req.query.termId);
  if (!studentId || !sessionId || !termId) {
    res.status(400).json({ error: 'studentId, sessionId, and termId are required.' });
    return;
  }
  const sheet = buildStudentReportSheet(studentId, sessionId, termId, false);
  if (!sheet) {
    res.status(404).json({ error: 'Report sheet not found for selected student/term.' });
    return;
  }
  res.json({ report: sheet });
});

router.get('/results/export', (req: AuthRequest, res) => {
  const sessionId = Number(req.query.sessionId || 0);
  const termId = Number(req.query.termId || 0);
  const classArmId = Number(req.query.classArmId || 0);

  const clauses: string[] = ['1=1'];
  const params: Array<number> = [];
  if (sessionId) { clauses.push('r.session_id = ?'); params.push(sessionId); }
  if (termId) { clauses.push('r.term_id = ?'); params.push(termId); }
  if (classArmId) { clauses.push('r.class_arm_id = ?'); params.push(classArmId); }

  const rows = db.prepare(`
    SELECT s.admission_number, s.last_name, s.first_name, c.name as class_name, ca.name as arm_name,
           sub.code as subject_code, sub.name as subject_name, r.ca_score, r.exam_score, r.total_score,
           r.grade, r.remark, r.status, ses.name as session_name, t.name as term_name
    FROM results r
    JOIN students s ON s.id = r.student_id
    JOIN subjects sub ON sub.id = r.subject_id
    JOIN class_arms ca ON ca.id = r.class_arm_id
    JOIN classes c ON c.id = ca.class_id
    JOIN academic_sessions ses ON ses.id = r.session_id
    JOIN terms t ON t.id = r.term_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY c.level_order ASC, ca.name ASC, s.last_name ASC, sub.name ASC
  `).all(...params) as Array<Record<string, any>>;

  const header = ['Admission No', 'Student Name', 'Class', 'Arm', 'Session', 'Term', 'Subject Code', 'Subject', 'CA', 'Exam', 'Total', 'Grade', 'Remark', 'Status'];
  const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.admission_number,
        `${r.last_name} ${r.first_name}`,
        r.class_name,
        r.arm_name,
        r.session_name,
        r.term_name,
        r.subject_code,
        r.subject_name,
        r.ca_score,
        r.exam_score,
        r.total_score,
        r.grade,
        r.remark,
        r.status,
      ]
        .map(csvEscape)
        .join(',')
    ),
  ];

  logAudit(actorFrom(req), 'RESULTS_CSV_EXPORTED', 'results', 'export', { rowCount: rows.length }, getClientIp(req));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="dominion-results-export.csv"');
  res.send(lines.join('\n'));
});

// ==================== RESULT CHECKING PINS ====================
router.get('/pins', (_req, res) => {
  const pins = db.prepare(`
    SELECT p.id, p.pin_prefix, p.student_id, p.session_id, p.term_id, p.max_uses, p.uses_count,
           p.expires_at, p.is_active, p.created_at,
           s.admission_number, s.first_name, s.last_name,
           ses.name as session_name, t.name as term_name
    FROM result_checking_pins p
    JOIN students s ON s.id = p.student_id
    JOIN academic_sessions ses ON ses.id = p.session_id
    JOIN terms t ON t.id = p.term_id
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT 200
  `).all();
  res.json({ pins });
});

router.post('/pins/generate', (req: AuthRequest, res) => {
  const { studentId, classArmId, sessionId, termId, maxUses, expiryDays } = req.body as {
    studentId?: number;
    classArmId?: number;
    sessionId?: number;
    termId?: number;
    maxUses?: number;
    expiryDays?: number;
  };

  if (!sessionId || !termId || (!studentId && !classArmId)) {
    res.status(400).json({ error: 'Session, term, and either a student or class arm are required.' });
    return;
  }

  const targetStudents: Array<{ id: number; admission_number: string; first_name: string; last_name: string }> = studentId
    ? (db.prepare('SELECT id, admission_number, first_name, last_name FROM students WHERE id = ? AND is_active = 1').all(studentId) as any)
    : (db.prepare(`
        SELECT s.id, s.admission_number, s.first_name, s.last_name
        FROM students s
        JOIN student_enrollments se ON se.student_id = s.id
        WHERE se.class_arm_id = ? AND se.session_id = ? AND se.term_id = ? AND s.is_active = 1
      `).all(Number(classArmId), Number(sessionId), Number(termId)) as any);

  if (targetStudents.length === 0) {
    res.status(404).json({ error: 'No active enrolled students found for PIN generation.' });
    return;
  }

  const uses = Math.max(1, Math.min(50, Number(maxUses) || 5));
  const days = Math.max(7, Math.min(730, Number(expiryDays) || 180));
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  const issuedPins: Array<{
    studentId: number;
    admissionNumber: string;
    studentName: string;
    pin: string;
    expiresAt: string;
    maxUses: number;
  }> = [];

  db.exec('BEGIN');
  try {
    const ins = db.prepare(`
      INSERT INTO result_checking_pins (pin_hash, pin_prefix, student_id, session_id, term_id, max_uses, uses_count, expires_at, is_active, issued_by)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1, ?)
    `);
    for (const stu of targetStudents) {
      const plainPin = generateSecurePin(10);
      ins.run(
        hashSecret(plainPin),
        plainPin.slice(0, 4),
        stu.id,
        sessionId,
        termId,
        uses,
        expiresAt,
        req.auth!.userId
      );
      issuedPins.push({
        studentId: stu.id,
        admissionNumber: stu.admission_number,
        studentName: `${stu.last_name} ${stu.first_name}`,
        pin: plainPin,
        expiresAt,
        maxUses: uses,
      });
    }
    db.exec('COMMIT');
    logAudit(
      actorFrom(req),
      'RESULT_PINS_GENERATED',
      'result_checking_pins',
      studentId ? `student:${studentId}` : `arm:${classArmId}`,
      { count: issuedPins.length, sessionId, termId, maxUses: uses },
      getClientIp(req)
    );
    res.status(201).json({ ok: true, issuedPins });
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Failed to generate PINs.' });
  }
});

router.patch('/pins/:id/revoke', (req: AuthRequest, res) => {
  const pinId = Number(req.params.id);
  db.prepare('UPDATE result_checking_pins SET is_active = 0 WHERE id = ?').run(pinId);
  logAudit(actorFrom(req), 'RESULT_PIN_REVOKED', 'result_checking_pins', pinId, {}, getClientIp(req));
  res.json({ ok: true });
});

// ==================== CMS, ANNOUNCEMENTS, INQUIRIES & AUDIT ====================
router.get('/settings', (_req, res) => {
  res.json({ settings: getSettingsMap() });
});

router.put('/settings', (req: AuthRequest, res) => {
  const updates = req.body as Record<string, string>;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'Settings payload is required.' });
    return;
  }

  db.exec('BEGIN');
  try {
    const stmt = db.prepare(`
      INSERT INTO school_settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    for (const [k, v] of Object.entries(updates)) {
      if (k.startsWith('_dev_')) continue;
      if ((k.endsWith('_url') || k === 'principal_photo_url' || k === 'hero_image_url' || k === 'crest_image_url') && v && !isValidImageUrlOrDataUri(String(v))) {
        throw new Error(`Invalid image path or data URI for ${k}`);
      }
      stmt.run(k, String(v ?? ''));
    }
    db.exec('COMMIT');
    logAudit(actorFrom(req), 'SCHOOL_SETTINGS_UPDATED', 'school_settings', 'cms', { keys: Object.keys(updates) }, getClientIp(req));
    res.json({ ok: true, settings: getSettingsMap() });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Failed to update settings.' });
  }
});

router.get('/announcements', (_req, res) => {
  const items = db.prepare('SELECT * FROM announcements ORDER BY is_pinned DESC, event_date DESC, id DESC').all();
  res.json({ announcements: items });
});

router.post('/announcements', (req: AuthRequest, res) => {
  const { title, category, summary, content, imageUrl, eventDate, isPublished, isPinned } = req.body as Record<string, any>;
  if (!title?.trim() || !summary?.trim() || !content?.trim() || !eventDate?.trim()) {
    res.status(400).json({ error: 'Title, summary, content, and event date are required.' });
    return;
  }
  if (imageUrl && !isValidImageUrlOrDataUri(imageUrl)) {
    res.status(400).json({ error: 'Invalid announcement image.' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO announcements (title, category, summary, content, image_url, event_date, is_published, is_pinned, author_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    title.trim(),
    (category || 'General').trim(),
    summary.trim(),
    content.trim(),
    imageUrl || '',
    eventDate.trim(),
    isPublished === false ? 0 : 1,
    isPinned ? 1 : 0,
    req.auth!.userId
  );
  logAudit(actorFrom(req), 'ANNOUNCEMENT_PUBLISHED', 'announcement', r.lastInsertRowid, { title: title.trim() }, getClientIp(req));
  res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) });
});

router.delete('/announcements/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  logAudit(actorFrom(req), 'ANNOUNCEMENT_DELETED', 'announcement', id, {}, getClientIp(req));
  res.json({ ok: true });
});

router.get('/inquiries', (_req, res) => {
  const inquiries = db.prepare('SELECT * FROM contact_inquiries ORDER BY created_at DESC').all();
  const admissions = db.prepare('SELECT * FROM admissions_applications ORDER BY created_at DESC').all();
  res.json({ inquiries, admissions });
});

router.patch('/inquiries/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body as { status?: string };
  if (!['new', 'reviewed', 'resolved'].includes(String(status))) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  db.prepare('UPDATE contact_inquiries SET status = ? WHERE id = ?').run(String(status), id);
  logAudit(actorFrom(req), 'INQUIRY_STATUS_UPDATED', 'contact_inquiry', id, { status }, getClientIp(req));
  res.json({ ok: true });
});

router.patch('/admissions/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body as { status?: string };
  if (!['pending', 'shortlisted', 'admitted', 'declined'].includes(String(status))) {
    res.status(400).json({ error: 'Invalid admission status.' });
    return;
  }
  db.prepare('UPDATE admissions_applications SET status = ? WHERE id = ?').run(String(status), id);
  logAudit(actorFrom(req), 'ADMISSION_STATUS_UPDATED', 'admission_application', id, { status }, getClientIp(req));
  res.json({ ok: true });
});

router.get('/audit-logs', (_req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150').all();
  res.json({ logs });
});

router.delete('/demo-records', requireRoles('super_admin'), (req: AuthRequest, res) => {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM users WHERE is_demo = 1 AND id != ?').run(req.auth!.userId);
    db.prepare("DELETE FROM school_settings WHERE key = '_dev_demo_pins'").run();
    db.exec('COMMIT');
    logAudit(actorFrom(req), 'DEMO_RECORDS_PURGED', 'system', 'cleanup', {}, getClientIp(req));
    res.json({ ok: true, message: 'Sample development records have been removed.' });
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Failed to purge sample records.' });
  }
});

export default router;
