import express from 'express';
import { db, logAudit } from '../db.ts';
import { computeGradeFromScale, getAssessmentLimits, parseCsvRows } from '../helpers.ts';
import { getClientIp, requireAuth, requireRoles, type AuthRequest } from '../middleware.ts';

const router = express.Router();
router.use(requireAuth, requireRoles('teacher'));

function actorFrom(req: AuthRequest) {
  return { id: req.auth!.userId, name: req.auth!.fullName, role: req.auth!.role };
}

function verifyTeacherAssignment(teacherId: number, subjectId: number, classArmId: number, sessionId: number): boolean {
  const row = db.prepare(`
    SELECT id FROM teacher_subject_assignments
    WHERE teacher_id = ? AND subject_id = ? AND class_arm_id = ? AND session_id = ?
  `).get(teacherId, subjectId, classArmId, sessionId);
  return Boolean(row);
}

router.get('/workspace', (req: AuthRequest, res) => {
  const teacherId = req.auth!.teacherId!;
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(teacherId);
  const assignments = db.prepare(`
    SELECT tsa.*, s.code as subject_code, s.name as subject_name,
           ca.name as arm_name, c.name as class_name, c.level_order,
           ses.name as session_name
    FROM teacher_subject_assignments tsa
    JOIN subjects s ON s.id = tsa.subject_id
    JOIN class_arms ca ON ca.id = tsa.class_arm_id
    JOIN classes c ON c.id = ca.class_id
    JOIN academic_sessions ses ON ses.id = tsa.session_id
    WHERE tsa.teacher_id = ?
    ORDER BY ses.name DESC, c.level_order ASC, ca.name ASC, s.name ASC
  `).all(teacherId);

  const sessions = db.prepare('SELECT * FROM academic_sessions ORDER BY name DESC').all();
  const terms = db.prepare('SELECT * FROM terms ORDER BY term_order ASC').all();
  const limits = getAssessmentLimits();
  const gradingScales = db.prepare('SELECT * FROM grading_scales ORDER BY sort_order ASC').all();

  res.json({ teacher, assignments, sessions, terms, limits, gradingScales });
});

router.get('/roster', (req: AuthRequest, res) => {
  const teacherId = req.auth!.teacherId!;
  const subjectId = Number(req.query.subjectId);
  const classArmId = Number(req.query.classArmId);
  const sessionId = Number(req.query.sessionId);
  const termId = Number(req.query.termId);

  if (!subjectId || !classArmId || !sessionId || !termId) {
    res.status(400).json({ error: 'subjectId, classArmId, sessionId, and termId are required.' });
    return;
  }

  if (!verifyTeacherAssignment(teacherId, subjectId, classArmId, sessionId)) {
    res.status(403).json({ error: 'Access denied: you are not assigned to this class and subject.' });
    return;
  }

  const students = db.prepare(`
    SELECT s.id as student_id, s.admission_number, s.first_name, s.last_name, s.middle_name,
           r.id as result_id, r.ca_score, r.exam_score, r.total_score, r.grade, r.remark,
           COALESCE(r.status, 'pending') as status, r.updated_at
    FROM student_enrollments se
    JOIN students s ON s.id = se.student_id
    LEFT JOIN results r ON r.student_id = s.id
      AND r.subject_id = ? AND r.class_arm_id = ? AND r.session_id = ? AND r.term_id = ?
    WHERE se.class_arm_id = ? AND se.session_id = ? AND se.term_id = ? AND s.is_active = 1
    ORDER BY s.last_name ASC, s.first_name ASC
  `).all(subjectId, classArmId, sessionId, termId, classArmId, sessionId, termId);

  res.json({ students, limits: getAssessmentLimits() });
});

router.post('/results/save', (req: AuthRequest, res) => {
  const teacherId = req.auth!.teacherId!;
  const { subjectId, classArmId, sessionId, termId, entries } = req.body as {
    subjectId?: number;
    classArmId?: number;
    sessionId?: number;
    termId?: number;
    entries?: Array<{ studentId: number; caScore: number; examScore: number }>;
  };

  if (!subjectId || !classArmId || !sessionId || !termId || !Array.isArray(entries)) {
    res.status(400).json({ error: 'Invalid score payload.' });
    return;
  }

  if (!verifyTeacherAssignment(teacherId, subjectId, classArmId, sessionId)) {
    res.status(403).json({ error: 'Access denied: you are not assigned to this class and subject.' });
    return;
  }

  const limits = getAssessmentLimits();
  let savedCount = 0;
  const skippedLocked: number[] = [];

  db.exec('BEGIN');
  try {
    const checkEnroll = db.prepare('SELECT id FROM student_enrollments WHERE student_id = ? AND class_arm_id = ? AND session_id = ? AND term_id = ?');
    const checkResult = db.prepare('SELECT id, status FROM results WHERE student_id = ? AND subject_id = ? AND session_id = ? AND term_id = ?');
    const upsert = db.prepare(`
      INSERT INTO results (student_id, subject_id, class_arm_id, session_id, term_id, teacher_id, ca_score, exam_score, total_score, grade, remark, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', datetime('now'))
      ON CONFLICT(student_id, subject_id, term_id, session_id) DO UPDATE SET
        ca_score = excluded.ca_score,
        exam_score = excluded.exam_score,
        total_score = excluded.total_score,
        grade = excluded.grade,
        remark = excluded.remark,
        teacher_id = excluded.teacher_id,
        class_arm_id = excluded.class_arm_id,
        updated_at = datetime('now')
    `);

    for (const item of entries) {
      const ca = Number(item.caScore);
      const exam = Number(item.examScore);
      if (Number.isNaN(ca) || Number.isNaN(exam) || ca < 0 || ca > limits.maxCa || exam < 0 || exam > limits.maxExam) {
        throw new Error(`Invalid score values for student ID ${item.studentId}. Limits: CA 0-${limits.maxCa}, Exam 0-${limits.maxExam}.`);
      }

      const enrolled = checkEnroll.get(item.studentId, classArmId, sessionId, termId);
      if (!enrolled) {
        throw new Error(`Student ID ${item.studentId} is not enrolled in this class arm for the selected term.`);
      }

      const existing = checkResult.get(item.studentId, subjectId, sessionId, termId) as { id: number; status: string } | undefined;
      if (existing && (existing.status === 'approved' || existing.status === 'published')) {
        skippedLocked.push(item.studentId);
        continue;
      }

      const total = Math.round((ca + exam) * 100) / 100;
      const g = computeGradeFromScale(total);
      upsert.run(item.studentId, subjectId, classArmId, sessionId, termId, teacherId, ca, exam, total, g.grade, g.remark);
      savedCount++;
    }

    db.exec('COMMIT');
    logAudit(
      actorFrom(req),
      'TEACHER_RESULTS_SAVED',
      'results',
      `${classArmId}:${subjectId}`,
      { sessionId, termId, savedCount, skippedLockedCount: skippedLocked.length },
      getClientIp(req)
    );
    res.json({ ok: true, savedCount, skippedLocked });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Failed to save results.' });
  }
});

router.post('/results/bulk-csv', (req: AuthRequest, res) => {
  const teacherId = req.auth!.teacherId!;
  const { subjectId, classArmId, sessionId, termId, csvContent } = req.body as {
    subjectId?: number;
    classArmId?: number;
    sessionId?: number;
    termId?: number;
    csvContent?: string;
  };

  if (!subjectId || !classArmId || !sessionId || !termId || !csvContent?.trim()) {
    res.status(400).json({ error: 'Class, subject, term, and CSV file content are required.' });
    return;
  }

  if (!verifyTeacherAssignment(teacherId, subjectId, classArmId, sessionId)) {
    res.status(403).json({ error: 'Access denied: you are not assigned to this class and subject.' });
    return;
  }

  const rows = parseCsvRows(csvContent);
  if (rows.length < 2) {
    res.status(400).json({ error: 'CSV must contain a header row and at least one student score row.' });
    return;
  }

  const header = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const admIdx = header.findIndex((h) => h.includes('admission'));
  const caIdx = header.findIndex((h) => h === 'ca_score' || h === 'ca');
  const examIdx = header.findIndex((h) => h === 'exam_score' || h === 'exam');

  if (admIdx === -1 || caIdx === -1 || examIdx === -1) {
    res.status(400).json({ error: 'CSV header must include admission_number, ca_score, and exam_score columns.' });
    return;
  }

  const limits = getAssessmentLimits();
  let importedCount = 0;
  const rowErrors: string[] = [];

  db.exec('BEGIN');
  try {
    const findStu = db.prepare(`
      SELECT s.id, s.admission_number
      FROM students s
      JOIN student_enrollments se ON se.student_id = s.id
      WHERE UPPER(s.admission_number) = UPPER(?) AND se.class_arm_id = ? AND se.session_id = ? AND se.term_id = ? AND s.is_active = 1
    `);
    const checkResult = db.prepare('SELECT id, status FROM results WHERE student_id = ? AND subject_id = ? AND session_id = ? AND term_id = ?');
    const upsert = db.prepare(`
      INSERT INTO results (student_id, subject_id, class_arm_id, session_id, term_id, teacher_id, ca_score, exam_score, total_score, grade, remark, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', datetime('now'))
      ON CONFLICT(student_id, subject_id, term_id, session_id) DO UPDATE SET
        ca_score = excluded.ca_score,
        exam_score = excluded.exam_score,
        total_score = excluded.total_score,
        grade = excluded.grade,
        remark = excluded.remark,
        teacher_id = excluded.teacher_id,
        class_arm_id = excluded.class_arm_id,
        updated_at = datetime('now')
    `);

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const adm = (cols[admIdx] || '').trim();
      const ca = Number(cols[caIdx]);
      const exam = Number(cols[examIdx]);

      if (!adm) continue;
      const stu = findStu.get(adm, classArmId, sessionId, termId) as { id: number; admission_number: string } | undefined;
      if (!stu) {
        rowErrors.push(`Row ${i + 1}: Student ${adm} is not enrolled in this class arm.`);
        continue;
      }
      if (Number.isNaN(ca) || Number.isNaN(exam) || ca < 0 || ca > limits.maxCa || exam < 0 || exam > limits.maxExam) {
        rowErrors.push(`Row ${i + 1} (${adm}): Invalid score (CA 0-${limits.maxCa}, Exam 0-${limits.maxExam}).`);
        continue;
      }
      const existing = checkResult.get(stu.id, subjectId, sessionId, termId) as { id: number; status: string } | undefined;
      if (existing && (existing.status === 'approved' || existing.status === 'published')) {
        rowErrors.push(`Row ${i + 1} (${adm}): Locked (${existing.status}). Ask an administrator to reopen before editing.`);
        continue;
      }

      const total = Math.round((ca + exam) * 100) / 100;
      const g = computeGradeFromScale(total);
      upsert.run(stu.id, subjectId, classArmId, sessionId, termId, teacherId, ca, exam, total, g.grade, g.remark);
      importedCount++;
    }

    db.exec('COMMIT');
    logAudit(
      actorFrom(req),
      'TEACHER_BULK_CSV_UPLOAD',
      'results',
      `${classArmId}:${subjectId}`,
      { importedCount, errorCount: rowErrors.length },
      getClientIp(req)
    );
    res.json({ ok: true, importedCount, rowErrors });
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Failed to process CSV upload.' });
  }
});

router.post('/results/submit', (req: AuthRequest, res) => {
  const teacherId = req.auth!.teacherId!;
  const { subjectId, classArmId, sessionId, termId } = req.body as {
    subjectId?: number;
    classArmId?: number;
    sessionId?: number;
    termId?: number;
  };

  if (!subjectId || !classArmId || !sessionId || !termId) {
    res.status(400).json({ error: 'Subject, class arm, session, and term are required.' });
    return;
  }

  if (!verifyTeacherAssignment(teacherId, subjectId, classArmId, sessionId)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const info = db.prepare(`
    UPDATE results
    SET status = 'submitted', submitted_at = datetime('now'), updated_at = datetime('now')
    WHERE subject_id = ? AND class_arm_id = ? AND session_id = ? AND term_id = ? AND teacher_id = ? AND status = 'draft'
  `).run(subjectId, classArmId, sessionId, termId, teacherId);

  logAudit(
    actorFrom(req),
    'TEACHER_RESULTS_SUBMITTED',
    'results',
    `${classArmId}:${subjectId}`,
    { sessionId, termId, submittedCount: info.changes },
    getClientIp(req)
  );
  res.json({ ok: true, submittedCount: info.changes });
});

router.get('/class-teacher-students', (req: AuthRequest, res) => {
  const teacherId = req.auth!.teacherId!;
  const classArmId = Number(req.query.classArmId);
  const sessionId = Number(req.query.sessionId);
  const termId = Number(req.query.termId);

  if (!classArmId || !sessionId || !termId) {
    res.status(400).json({ error: 'classArmId, sessionId, and termId are required.' });
    return;
  }

  const isClassTeacher = db.prepare(`
    SELECT id FROM teacher_subject_assignments
    WHERE teacher_id = ? AND class_arm_id = ? AND session_id = ? AND is_class_teacher = 1
  `).get(teacherId, classArmId, sessionId);

  if (!isClassTeacher) {
    res.status(403).json({ error: 'Only the assigned Class Teacher can enter class comments and attendance.' });
    return;
  }

  const students = db.prepare(`
    SELECT s.id as student_id, s.admission_number, s.first_name, s.last_name,
           rc.class_teacher_comment, COALESCE(rc.attendance_present, se.attendance_present) as attendance_present,
           COALESCE(rc.attendance_total, se.attendance_total) as attendance_total
    FROM student_enrollments se
    JOIN students s ON s.id = se.student_id
    LEFT JOIN result_comments rc ON rc.student_id = s.id AND rc.session_id = se.session_id AND rc.term_id = se.term_id
    WHERE se.class_arm_id = ? AND se.session_id = ? AND se.term_id = ? AND s.is_active = 1
    ORDER BY s.last_name ASC, s.first_name ASC
  `).all(classArmId, sessionId, termId);

  res.json({ students });
});

router.put('/class-teacher-remark', (req: AuthRequest, res) => {
  const teacherId = req.auth!.teacherId!;
  const { studentId, classArmId, sessionId, termId, comment, attendancePresent, attendanceTotal } = req.body as Record<string, any>;

  const isClassTeacher = db.prepare(`
    SELECT id FROM teacher_subject_assignments
    WHERE teacher_id = ? AND class_arm_id = ? AND session_id = ? AND is_class_teacher = 1
  `).get(teacherId, Number(classArmId), Number(sessionId));

  if (!isClassTeacher) {
    res.status(403).json({ error: 'You are not the assigned Class Teacher for this class arm.' });
    return;
  }

  db.prepare(`
    INSERT INTO result_comments (student_id, session_id, term_id, class_teacher_comment, attendance_present, attendance_total, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(student_id, session_id, term_id) DO UPDATE SET
      class_teacher_comment = excluded.class_teacher_comment,
      attendance_present = excluded.attendance_present,
      attendance_total = excluded.attendance_total,
      updated_by = excluded.updated_by,
      updated_at = datetime('now')
  `).run(
    Number(studentId),
    Number(sessionId),
    Number(termId),
    String(comment || ''),
    Number(attendancePresent || 0),
    Number(attendanceTotal || 60),
    req.auth!.userId
  );

  logAudit(actorFrom(req), 'CLASS_TEACHER_REMARK_SAVED', 'result_comment', `${studentId}:${sessionId}:${termId}`, {}, getClientIp(req));
  res.json({ ok: true });
});

export default router;
