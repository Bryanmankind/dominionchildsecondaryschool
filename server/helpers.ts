import { db } from './db.ts';

export interface GradeMatch {
  grade: string;
  description: string;
  remark: string;
}

export function computeGradeFromScale(totalScore: number): GradeMatch {
  const scales = db.prepare(`
    SELECT min_score, max_score, grade, description, remark
    FROM grading_scales
    ORDER BY sort_order ASC, min_score DESC
  `).all() as Array<{
    min_score: number;
    max_score: number;
    grade: string;
    description: string;
    remark: string;
  }>;

  const rounded = Math.round(totalScore * 100) / 100;
  for (const s of scales) {
    if (rounded >= s.min_score && rounded <= s.max_score) {
      return { grade: s.grade, description: s.description, remark: s.remark };
    }
  }
  // Fallback boundary match by min_score descending
  for (const s of scales) {
    if (rounded >= s.min_score) {
      return { grade: s.grade, description: s.description, remark: s.remark };
    }
  }
  return { grade: 'F9', description: 'Fail', remark: 'Needs Improvement' };
}

export function getAssessmentLimits(): { maxCa: number; maxExam: number } {
  const rows = db.prepare('SELECT code, max_score FROM assessments').all() as Array<{ code: string; max_score: number }>;
  const ca = rows.find((r) => r.code === 'CA')?.max_score ?? 40;
  const exam = rows.find((r) => r.code === 'EXAM')?.max_score ?? 60;
  return { maxCa: ca, maxExam: exam };
}

export function getSettingsMap(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM school_settings').all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    if (!r.key.startsWith('_dev_')) {
      map[r.key] = r.value;
    }
  }
  return map;
}

export function buildStudentReportSheet(
  studentId: number,
  sessionId: number,
  termId: number,
  onlyPublished: boolean
) {
  const student = db.prepare(`
    SELECT s.*, u.email as user_email
    FROM students s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `).get(studentId) as Record<string, any> | undefined;

  if (!student) return null;

  const session = db.prepare('SELECT * FROM academic_sessions WHERE id = ?').get(sessionId) as Record<string, any> | undefined;
  const term = db.prepare('SELECT * FROM terms WHERE id = ? AND session_id = ?').get(termId, sessionId) as Record<string, any> | undefined;
  if (!session || !term) return null;

  const enrollment = db.prepare(`
    SELECT se.*, ca.name as arm_name, c.name as class_name, c.section, ca.id as class_arm_id
    FROM student_enrollments se
    JOIN class_arms ca ON ca.id = se.class_arm_id
    JOIN classes c ON c.id = ca.class_id
    WHERE se.student_id = ? AND se.session_id = ? AND se.term_id = ?
  `).get(studentId, sessionId, termId) as Record<string, any> | undefined;

  const statusClause = onlyPublished ? "AND r.status = 'published'" : '';
  const results = db.prepare(`
    SELECT r.*, sub.code as subject_code, sub.name as subject_name, sub.department
    FROM results r
    JOIN subjects sub ON sub.id = r.subject_id
    WHERE r.student_id = ? AND r.session_id = ? AND r.term_id = ? ${statusClause}
    ORDER BY sub.is_core DESC, sub.name ASC
  `).all(studentId, sessionId, termId) as Array<Record<string, any>>;

  const commentRow = db.prepare(`
    SELECT * FROM result_comments
    WHERE student_id = ? AND session_id = ? AND term_id = ?
  `).get(studentId, sessionId, termId) as Record<string, any> | undefined;

  const settings = getSettingsMap();
  const passingThreshold = Number(settings.passing_threshold || '50');
  const showPosition = settings.show_class_position === 'true';

  const totalAggregate = results.reduce((sum, r) => sum + Number(r.total_score || 0), 0);
  const subjectCount = results.length;
  const averageScore = subjectCount > 0 ? Math.round((totalAggregate / subjectCount) * 100) / 100 : 0;
  const subjectsPassed = results.filter((r) => Number(r.total_score) >= passingThreshold).length;

  let classPosition: number | null = null;
  let classTotalStudents: number | null = null;

  if (showPosition && enrollment && subjectCount > 0) {
    const peers = db.prepare(`
      SELECT r.student_id, AVG(r.total_score) as avg_score, SUM(r.total_score) as sum_score
      FROM results r
      WHERE r.class_arm_id = ? AND r.session_id = ? AND r.term_id = ? ${onlyPublished ? "AND r.status = 'published'" : ''}
      GROUP BY r.student_id
      ORDER BY avg_score DESC, sum_score DESC
    `).all(enrollment.class_arm_id, sessionId, termId) as Array<{ student_id: number; avg_score: number }>;

    classTotalStudents = peers.length;
    const idx = peers.findIndex((p) => p.student_id === studentId);
    if (idx !== -1) {
      classPosition = idx + 1;
    }
  }

  const limits = getAssessmentLimits();
  const gradingScales = db.prepare('SELECT * FROM grading_scales ORDER BY sort_order ASC').all();

  return {
    school: {
      name: settings.school_name || 'Dominion Child Secondary School',
      motto: settings.school_motto || '',
      address: settings.school_address || '',
      phone: settings.school_phone || '',
      email: settings.school_email || '',
      crestUrl: settings.crest_image_url || '/src/assets/images/school_crest_1796764923129.jpg',
      principalName: settings.principal_name || 'School Principal',
    },
    student: {
      id: student.id,
      admissionNumber: student.admission_number,
      fullName: `${student.last_name}, ${student.first_name}${student.middle_name ? ' ' + student.middle_name : ''}`,
      firstName: student.first_name,
      lastName: student.last_name,
      middleName: student.middle_name || '',
      gender: student.gender,
      passportUrl: student.passport_url || '',
      className: enrollment?.class_name || 'Unassigned',
      armName: enrollment?.arm_name || '',
      section: enrollment?.section || '',
    },
    academic: {
      sessionName: session.name,
      termName: term.name,
      nextTermBegins: term.next_term_begins || '',
      maxCa: limits.maxCa,
      maxExam: limits.maxExam,
    },
    attendance: {
      present: commentRow?.attendance_present ?? enrollment?.attendance_present ?? 0,
      total: commentRow?.attendance_total ?? enrollment?.attendance_total ?? 60,
    },
    results: results.map((r) => ({
      id: r.id,
      subjectCode: r.subject_code,
      subjectName: r.subject_name,
      caScore: Number(r.ca_score),
      examScore: Number(r.exam_score),
      totalScore: Number(r.total_score),
      grade: r.grade,
      remark: r.remark,
      status: r.status,
    })),
    summary: {
      totalAggregate: Math.round(totalAggregate * 100) / 100,
      maxObtainable: subjectCount * (limits.maxCa + limits.maxExam),
      averageScore,
      subjectCount,
      subjectsPassed,
      classPosition,
      classTotalStudents,
      showPosition,
      promotionStatus: commentRow?.promotion_status || enrollment?.promotion_status || '',
    },
    remarks: {
      classTeacherComment: commentRow?.class_teacher_comment || '',
      principalComment: commentRow?.principal_comment || '',
    },
    gradingScales,
  };
}

export function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}
