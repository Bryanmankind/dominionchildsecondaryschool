import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashSecret } from './security.ts';

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'dominion_srms.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS internal_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      is_current INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS terms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      term_order INTEGER NOT NULL DEFAULT 1,
      is_current INTEGER NOT NULL DEFAULT 0,
      resumption_date TEXT,
      next_term_begins TEXT,
      UNIQUE(session_id, name)
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      section TEXT NOT NULL CHECK(section IN ('Junior', 'Senior')),
      level_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS class_arms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 35,
      UNIQUE(class_id, name)
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      admission_number TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      middle_name TEXT DEFAULT '',
      gender TEXT NOT NULL CHECK(gender IN ('Male', 'Female')),
      date_of_birth TEXT,
      passport_url TEXT DEFAULT '',
      guardian_name TEXT NOT NULL,
      guardian_phone TEXT NOT NULL,
      guardian_email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      staff_id TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      department TEXT NOT NULL,
      qualification TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      is_core INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS teacher_subject_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      class_arm_id INTEGER NOT NULL REFERENCES class_arms(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      is_class_teacher INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(teacher_id, subject_id, class_arm_id, session_id)
    );

    CREATE TABLE IF NOT EXISTS student_enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_arm_id INTEGER NOT NULL REFERENCES class_arms(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
      attendance_present INTEGER NOT NULL DEFAULT 0,
      attendance_total INTEGER NOT NULL DEFAULT 60,
      promotion_status TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, session_id, term_id)
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      max_score INTEGER NOT NULL CHECK(max_score > 0),
      weight_order INTEGER NOT NULL DEFAULT 1,
      description TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS grading_scales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      min_score REAL NOT NULL,
      max_score REAL NOT NULL,
      grade TEXT NOT NULL,
      description TEXT NOT NULL,
      remark TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      class_arm_id INTEGER NOT NULL REFERENCES class_arms(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
      teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      ca_score REAL NOT NULL DEFAULT 0,
      exam_score REAL NOT NULL DEFAULT 0,
      total_score REAL NOT NULL DEFAULT 0,
      grade TEXT NOT NULL,
      remark TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'submitted', 'approved', 'published')),
      submitted_at TEXT,
      approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      approved_at TEXT,
      published_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, term_id, session_id)
    );

    CREATE TABLE IF NOT EXISTS result_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
      class_teacher_comment TEXT DEFAULT '',
      principal_comment TEXT DEFAULT '',
      attendance_present INTEGER DEFAULT 0,
      attendance_total INTEGER DEFAULT 60,
      promotion_status TEXT DEFAULT '',
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, session_id, term_id)
    );

    CREATE TABLE IF NOT EXISTS result_checking_pins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pin_hash TEXT NOT NULL,
      pin_prefix TEXT NOT NULL,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
      term_id INTEGER NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
      max_uses INTEGER NOT NULL DEFAULT 5,
      uses_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      issued_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      summary TEXT NOT NULL,
      content TEXT NOT NULL,
      image_url TEXT DEFAULT '',
      event_date TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS school_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'reviewed', 'resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admissions_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL UNIQUE,
      applicant_name TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      gender TEXT NOT NULL,
      target_class TEXT NOT NULL,
      previous_school TEXT NOT NULL,
      guardian_name TEXT NOT NULL,
      guardian_phone TEXT NOT NULL,
      guardian_email TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'shortlisted', 'admitted', 'declined')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      details_json TEXT DEFAULT '{}',
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_results_lookup ON results(student_id, session_id, term_id, status);
    CREATE INDEX IF NOT EXISTS idx_results_class_subject ON results(class_arm_id, subject_id, session_id, term_id);
    CREATE INDEX IF NOT EXISTS idx_pins_student_term ON result_checking_pins(student_id, session_id, term_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_enrollments_arm ON student_enrollments(class_arm_id, session_id, term_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
  `);
}

export function getSessionSigningSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const existing = db.prepare('SELECT value FROM internal_secrets WHERE key = ?').get('session_hmac_secret') as { value: string } | undefined;
  if (existing?.value) {
    return existing.value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT OR IGNORE INTO internal_secrets (key, value) VALUES (?, ?)').run('session_hmac_secret', generated);
  return generated;
}

export function logAudit(
  actor: { id?: number | null; name: string; role: string } | null,
  action: string,
  entityType: string,
  entityId: string | number | bigint = '',
  details: Record<string, unknown> = {},
  ipAddress = ''
): void {
  try {
    db.prepare(`
      INSERT INTO audit_logs (actor_user_id, actor_name, actor_role, action, entity_type, entity_id, details_json, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      actor?.id ?? null,
      actor?.name ?? 'System',
      actor?.role ?? 'system',
      action,
      entityType,
      String(entityId),
      JSON.stringify(details),
      ipAddress
    );
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

export function seedInitialData(): void {
  initializeDatabase();

  // Seed core roles
  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name, label, description) VALUES (?, ?, ?)');
  insertRole.run('super_admin', 'Super Administrator', 'Full system governance, security, settings, and result oversight');
  insertRole.run('school_admin', 'School Administrator', 'Student, staff, admissions, PIN, and result approval management');
  insertRole.run('teacher', 'Teacher', 'Assigned subject and class score entry, CSV upload, and submission');
  insertRole.run('student', 'Student', 'Secure student portal and PIN-verified examination result access');

  // Seed default assessments (40 CA + 60 Exam = 100)
  const assessmentCount = (db.prepare('SELECT COUNT(*) as c FROM assessments').get() as { c: number }).c;
  if (assessmentCount === 0) {
    const insAssess = db.prepare('INSERT INTO assessments (code, name, max_score, weight_order, description) VALUES (?, ?, ?, ?, ?)');
    insAssess.run('CA', 'Continuous Assessment', 40, 1, 'Combined classwork, assignments, and mid-term tests');
    insAssess.run('EXAM', 'Terminal Examination', 60, 2, 'End-of-term written and practical examination');
  }

  // Seed default grading scale
  const gradeCount = (db.prepare('SELECT COUNT(*) as c FROM grading_scales').get() as { c: number }).c;
  if (gradeCount === 0) {
    const insGrade = db.prepare('INSERT INTO grading_scales (min_score, max_score, grade, description, remark, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    insGrade.run(75, 100, 'A1', 'Distinction', 'Excellent', 1);
    insGrade.run(70, 74.99, 'B2', 'Very Good', 'Very Good', 2);
    insGrade.run(65, 69.99, 'B3', 'Good', 'Good', 3);
    insGrade.run(60, 64.99, 'C4', 'Credit', 'Credit', 4);
    insGrade.run(55, 59.99, 'C5', 'Credit', 'Credit', 5);
    insGrade.run(50, 54.99, 'C6', 'Credit', 'Credit', 6);
    insGrade.run(45, 49.99, 'D7', 'Pass', 'Pass', 7);
    insGrade.run(40, 44.99, 'E8', 'Pass', 'Fair', 8);
    insGrade.run(0, 39.99, 'F9', 'Fail', 'Needs Improvement', 9);
  }

  // Seed School Settings (CMS)
  const settingsCount = (db.prepare('SELECT COUNT(*) as c FROM school_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    const defaults: Record<string, string> = {
      school_name: 'Dominion Child Secondary School',
      school_short_name: 'Dominion Child',
      school_motto: 'Discipline, Integrity, and Academic Distinction',
      founded_year: '',
      school_address: 'Okehi Road, Etche Local Government Area, Rivers State, Nigeria',
      school_phone: '+234 (0) 803 412 8890',
      school_email: 'admissions@dominionchild.edu.ng',
      portal_email: 'registrar@dominionchild.edu.ng',
      office_hours: 'Mon - Fri, 7:30 AM - 4:00 PM',
      campus_lat: '5.0420',
      campus_lng: '7.0560',
      hero_headline: 'Raising Principled Scholars for a Changing World',
      hero_subtext: 'Located in Etche, Rivers State, Nigeria, Dominion Child Secondary School pairs rigorous Nigerian-British secondary scholarship with character formation, modern science laboratories, and disciplined mentorship.',
      hero_image_url: '/src/assets/images/ng_campus_courtyard_1796835733922.jpg',
      crest_image_url: '/src/assets/images/school_crest_1796764923129.jpg',
      principal_name: 'Dr. (Mrs.) Ugonma Njoku',
      principal_credentials: 'Ph.D. Educational Leadership, M.Ed., B.Sc. (Hons)',
      principal_photo_url: '/src/assets/images/ng_principal_portrait_1796835749902.jpg',
      principal_message: 'At Dominion Child Secondary School, Etche, every young person is known by name, challenged by high expectations, and guided with steadfast care. Our mandate extends beyond examination excellence—we cultivate curiosity, civic responsibility, and moral courage so our graduates thrive at leading Nigerian and global universities and in public life.',
      about_overview: 'Dominion Child Secondary School is an independent co-educational secondary institution in Etche, Rivers State, Nigeria, serving Junior Secondary (JSS 1–3) and Senior Secondary (SS 1–3) learners. Our purpose-built campus houses air-conditioned classrooms, dedicated Physics, Chemistry, and Biology laboratories, an ICT & Robotics studio, a Heritage Library Commons, and regulation athletics grounds.',
      history_narrative: JSON.stringify([
        { year: 'Founding', title: 'Founding Charter in Etche', description: 'Established in Etche Local Government Area, Rivers State, with a clear mandate to deliver disciplined, holistic Nigerian secondary education.' },
        { year: 'Growth', title: 'Senior Secondary & WAEC/NECO Accreditation', description: 'Expanded into full Senior Secondary (SS 1–3) streams with WAEC and NECO accreditation and strong five-credit distinctions in Mathematics and English Language.' },
        { year: 'Campus', title: 'Science Wing & Digital Commons', description: 'Commissioned dedicated Physics, Chemistry, and Biology laboratories alongside our ICT studio and Heritage Library Commons.' },
        { year: 'Today', title: 'Integrated Academic & Result Portal', description: 'Launched our unified digital Student Result Management System for transparent, verifiable terminal assessments across the 2026/2027 academic session.' },
      ]),
      vision_statement: 'To be a benchmark Nigerian secondary academy in Rivers State renowned for producing intellectually fearless, ethically grounded, and globally competitive young leaders.',
      mission_statement: 'To deliver rigorous, learner-centered instruction across the sciences, humanities, and creative arts within an orderly environment anchored in discipline, accountability, and service.',
      core_values: JSON.stringify([
        { title: 'Academic Rigor', detail: 'Daily mastery checks, structured laboratories, and diagnostic continuous assessment.' },
        { title: 'Moral Integrity', detail: 'Honesty in scholarship, personal responsibility, and mutual respect across houses.' },
        { title: 'Servant Leadership', detail: 'Prefectorial stewardship, community outreach in Etche, and peer mentoring.' },
        { title: 'Global Readiness', detail: 'Fluency in digital systems, quantitative reasoning, and clear persuasive writing.' },
      ]),
      management_team: JSON.stringify([
        { name: 'Dr. (Mrs.) Ugonma Njoku', role: 'Principal & Head of School', qualifications: 'Ph.D. Educational Leadership, M.Ed., B.Sc. (Hons)', bio: '22 years in Nigerian secondary school leadership, curriculum supervision, and WAEC examining.' },
        { name: 'Mr. Chukwuemeka Nwosu', role: 'Vice Principal (Academics)', qualifications: 'M.Sc. Applied Mathematics, PGDE', bio: 'Oversees timetable architecture, departmental quality assurance, and examination standards.' },
        { name: 'Mrs. Amina Ibrahim-Sule', role: 'Vice Principal (Administration & Pastoral)', qualifications: 'M.Ed. Guidance & Counselling', bio: 'Leads student welfare, pastoral care, co-curricular societies, and parent liaison.' },
        { name: 'Mr. Oluwaseun Ogunleye', role: 'School Bursar & Finance Director', qualifications: 'ACA, B.Sc. Accounting', bio: 'Directs institutional stewardship, tuition bursaries, and campus infrastructure planning.' },
      ]),
      departments_json: JSON.stringify([
        { name: 'Science & Technology', head: 'Mrs. Grace Eze', subjects: 'Physics, Chemistry, Biology, Agricultural Science, ICT & Robotics', summary: 'Hands-on experimental inquiry across three dedicated wet labs and a 40-workstation computing studio.' },
        { name: 'Mathematics & Quantitative Reasoning', head: 'Mr. Chukwuemeka Nwosu', subjects: 'General Mathematics, Further Mathematics, Data Processing', summary: 'Structured problem solving preparing students for WAEC, NECO, JAMB, and STEM degrees.' },
        { name: 'Humanities & Languages', head: 'Mrs. Adesuwa Omoregie', subjects: 'English Language, Literature-in-English, Government, History, French, Civic Education', summary: 'Rhetoric, close textual study, Literary & Debating society, and fluent communication.' },
        { name: 'Business & Commercial Studies', head: 'Mr. Babatunde Ajayi', subjects: 'Economics, Financial Accounting, Commerce, Business Studies', summary: 'Applied financial literacy, enterprise simulations, and macroeconomic analysis.' },
        { name: 'Creative Arts & Physical Education', head: 'Coach Victor Mensah', subjects: 'Fine & Applied Arts, Music, Physical & Health Education', summary: 'Choral ensemble, studio design, inter-house athletics, football, basketball, and track.' },
      ]),
      admission_requirements: JSON.stringify([
        'Completed Dominion Child Admission Application Form (online or at the Admissions Office, Etche).',
        'Certified copy of candidate birth certificate.',
        'Last two years of official school academic transcripts / report cards.',
        'Two recent colour passport photographs.',
        'Successful performance in the Dominion Child Entrance Assessment (Mathematics, English, and Verbal/Quantitative Reasoning) and family interview.',
      ]),
      school_calendar: JSON.stringify([
        { date: 'Sept 14, 2026', event: 'First Term 2026/2027 Resumption & Orientation', category: 'Term Dates' },
        { date: 'Oct 22–23, 2026', event: 'Mid-Term Open Day & Parent-Teacher Conferences', category: 'Academic' },
        { date: 'Dec 1–10, 2026', event: 'First Term Terminal Examinations', category: 'Examinations' },
        { date: 'Jan 11, 2027', event: 'Second Term Resumption', category: 'Term Dates' },
        { date: 'Apr 26, 2027', event: 'Third Term Resumption & Entrance Exam Window', category: 'Admissions' },
      ]),
      gallery_items: JSON.stringify([
        { title: 'Main Academic Courtyard', category: 'Campus', imageUrl: '/src/assets/images/ng_campus_courtyard_1796835733922.jpg', caption: 'Central academic quadrangle and classroom blocks in Etche, Rivers State.' },
        { title: 'Senior Chemistry & Microscopy Lab', category: 'Laboratories', imageUrl: '/src/assets/images/ng_science_lab_1796835734575.jpg', caption: 'SS 2 students conducting titration and optical microscopy practicals.' },
        { title: 'Heritage Library & Study Commons', category: 'Library', imageUrl: '/src/assets/images/ng_library_commons_1796835735512.jpg', caption: 'Quiet senior and junior reading tables and curated reference collection.' },
        { title: 'Championship Athletics Oval', category: 'Sports', imageUrl: '/src/assets/images/ng_sports_oval_1796835735275.jpg', caption: 'Inter-house track and field oval and natural grass football pitch.' },
      ]),
      show_class_position: 'true',
      passing_threshold: '50',
    };
    const insSet = db.prepare('INSERT INTO school_settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(defaults)) {
      insSet.run(k, v);
    }
  }

  // Seed academic structure if empty
  const classCount = (db.prepare('SELECT COUNT(*) as c FROM classes').get() as { c: number }).c;
  if (classCount === 0) {
    const insClass = db.prepare('INSERT INTO classes (name, section, level_order) VALUES (?, ?, ?)');
    const cIds = [
      insClass.run('JSS 1', 'Junior', 1).lastInsertRowid,
      insClass.run('JSS 2', 'Junior', 2).lastInsertRowid,
      insClass.run('JSS 3', 'Junior', 3).lastInsertRowid,
      insClass.run('SS 1', 'Senior', 4).lastInsertRowid,
      insClass.run('SS 2', 'Senior', 5).lastInsertRowid,
      insClass.run('SS 3', 'Senior', 6).lastInsertRowid,
    ];
    const insArm = db.prepare('INSERT INTO class_arms (class_id, name, capacity) VALUES (?, ?, ?)');
    for (const cid of cIds) {
      insArm.run(cid, 'Gold', 35);
      insArm.run(cid, 'Silver', 35);
    }
  }

  const subjCount = (db.prepare('SELECT COUNT(*) as c FROM subjects').get() as { c: number }).c;
  if (subjCount === 0) {
    const insSubj = db.prepare('INSERT INTO subjects (code, name, department, is_core) VALUES (?, ?, ?, ?)');
    insSubj.run('MTH', 'Mathematics', 'Mathematics & Quantitative Reasoning', 1);
    insSubj.run('ENG', 'English Language', 'Humanities & Languages', 1);
    insSubj.run('PHY', 'Physics', 'Science & Technology', 0);
    insSubj.run('CHM', 'Chemistry', 'Science & Technology', 0);
    insSubj.run('BIO', 'Biology', 'Science & Technology', 0);
    insSubj.run('ICT', 'Computer Science & ICT', 'Science & Technology', 1);
    insSubj.run('ECO', 'Economics', 'Business & Commercial Studies', 0);
    insSubj.run('CIV', 'Civic Education', 'Humanities & Languages', 1);
  }

  const sessCount = (db.prepare('SELECT COUNT(*) as c FROM academic_sessions').get() as { c: number }).c;
  if (sessCount === 0) {
    const sess1 = db.prepare('INSERT INTO academic_sessions (name, is_current) VALUES (?, ?)').run('2026/2027', 1).lastInsertRowid;
    const sess2 = db.prepare('INSERT INTO academic_sessions (name, is_current) VALUES (?, ?)').run('2025/2026', 0).lastInsertRowid;

    const insTerm = db.prepare('INSERT INTO terms (session_id, name, term_order, is_current, resumption_date, next_term_begins) VALUES (?, ?, ?, ?, ?, ?)');
    insTerm.run(sess1, 'First Term', 1, 1, '2026-09-14', '2027-01-11');
    insTerm.run(sess1, 'Second Term', 2, 0, '2027-01-11', '2027-04-26');
    insTerm.run(sess1, 'Third Term', 3, 0, '2027-04-26', '2027-09-13');

    insTerm.run(sess2, 'First Term', 1, 0, '2025-09-08', '2026-01-12');
    insTerm.run(sess2, 'Second Term', 2, 0, '2026-01-12', '2026-04-27');
    insTerm.run(sess2, 'Third Term', 3, 0, '2026-04-27', '2026-09-14');
  }

  // Seed announcements if empty
  const annCount = (db.prepare('SELECT COUNT(*) as c FROM announcements').get() as { c: number }).c;
  if (annCount === 0) {
    const insAnn = db.prepare(`
      INSERT INTO announcements (title, category, summary, content, image_url, event_date, is_published, is_pinned)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insAnn.run(
      'First Term 2026/2027 Results Published on Student Portal',
      'Academic',
      'Parents and students may now retrieve verified First Term 2026/2027 report sheets using their admission number and Bursary PIN.',
      'Following academic board moderation, all approved First Term 2026/2027 examination results are live on the Dominion Child Student Portal. Students should obtain their official result-checking PIN slip from the Bursary or Class Registrar in Etche and verify their term report online.',
      '/src/assets/images/ng_library_commons_1796835735512.jpg',
      '2026-12-08',
      1
    );
    insAnn.run(
      '2026/2027 Entrance Examination & Scholarship Screening Open',
      'Admissions',
      'Applications are open for JSS 1, JSS 2, and SS 1 transfer candidates at our Etche, Rivers State campus.',
      'Prospective families in Etche and across Rivers State are invited to complete the online Admissions Application. Academic merit scholarships are awarded to top scorers in Mathematics and English.',
      '/src/assets/images/ng_campus_courtyard_1796835733922.jpg',
      '2026-09-01',
      1
    );
  }

  // Seed sample development accounts & records ONLY if no users exist yet and not in production
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0 && process.env.NODE_ENV !== 'production') {
    const roleMap = new Map<string, number>();
    for (const r of db.prepare('SELECT id, name FROM roles').all() as Array<{ id: number; name: string }>) {
      roleMap.set(r.name, r.id);
    }

    const insUser = db.prepare(`
      INSERT INTO users (email, username, password_hash, full_name, role_id, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, 1, 1)
    `);

    const superAdminId = Number(
      insUser.run(
        'superadmin@dominionchild.edu.ng',
        'superadmin',
        hashSecret('Admin@2026!'),
        'Dr. (Mrs.) Ugonma Njoku',
        roleMap.get('super_admin')!
      ).lastInsertRowid
    );

    const schoolAdminId = Number(
      insUser.run(
        'admin@dominionchild.edu.ng',
        'registrar',
        hashSecret('Registrar@2026!'),
        'Mr. Chukwuemeka Nwosu',
        roleMap.get('school_admin')!
      ).lastInsertRowid
    );

    const teacher1UserId = Number(
      insUser.run(
        't.okafor@dominionchild.edu.ng',
        'DCSS-TCH-01',
        hashSecret('Teacher@2026!'),
        'Mrs. Grace Eze',
        roleMap.get('teacher')!
      ).lastInsertRowid
    );

    const teacher2UserId = Number(
      insUser.run(
        'b.adebayo@dominionchild.edu.ng',
        'DCSS-TCH-02',
        hashSecret('Teacher@2026!'),
        'Mr. Babatunde Ajayi',
        roleMap.get('teacher')!
      ).lastInsertRowid
    );

    const insTeacher = db.prepare(`
      INSERT INTO teachers (user_id, staff_id, first_name, last_name, phone, department, qualification, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)
    `);
    const t1Id = Number(
      insTeacher.run(teacher1UserId, 'DCSS-TCH-01', 'Grace', 'Eze', '+2348035550101', 'Science & Technology', 'M.Sc. Chemistry, PGDE').lastInsertRowid
    );
    const t2Id = Number(
      insTeacher.run(teacher2UserId, 'DCSS-TCH-02', 'Babatunde', 'Ajayi', '+2348035550102', 'Mathematics & Quantitative Reasoning', 'B.Sc. Mathematics, TRCN').lastInsertRowid
    );

    // Get SS 2 Gold arm and current session/term
    const ss2Gold = db.prepare(`
      SELECT ca.id FROM class_arms ca
      JOIN classes c ON c.id = ca.class_id
      WHERE c.name = 'SS 2' AND ca.name = 'Gold'
    `).get() as { id: number };

    const ss1Gold = db.prepare(`
      SELECT ca.id FROM class_arms ca
      JOIN classes c ON c.id = ca.class_id
      WHERE c.name = 'SS 1' AND ca.name = 'Gold'
    `).get() as { id: number };

    const currentSession = db.prepare('SELECT id FROM academic_sessions WHERE is_current = 1').get() as { id: number };
    const firstTerm = db.prepare("SELECT id FROM terms WHERE session_id = ? AND name = 'First Term'").get(currentSession.id) as { id: number };
    const secondTerm = db.prepare("SELECT id FROM terms WHERE session_id = ? AND name = 'Second Term'").get(currentSession.id) as { id: number };

    const subjectsMap = new Map<string, number>();
    for (const s of db.prepare('SELECT id, code FROM subjects').all() as Array<{ id: number; code: string }>) {
      subjectsMap.set(s.code, s.id);
    }

    // Assign Teacher 1 (Grace Eze) to CHM, PHY, BIO for SS 2 Gold (and class teacher!)
    const insAssign = db.prepare(`
      INSERT INTO teacher_subject_assignments (teacher_id, subject_id, class_arm_id, session_id, is_class_teacher)
      VALUES (?, ?, ?, ?, ?)
    `);
    insAssign.run(t1Id, subjectsMap.get('CHM')!, ss2Gold.id, currentSession.id, 1);
    insAssign.run(t1Id, subjectsMap.get('PHY')!, ss2Gold.id, currentSession.id, 0);
    insAssign.run(t1Id, subjectsMap.get('BIO')!, ss2Gold.id, currentSession.id, 0);
    // Teacher 2 (Babatunde Ajayi) assigned to MTH & ENG for SS 2 Gold + MTH for SS 1 Gold
    insAssign.run(t2Id, subjectsMap.get('MTH')!, ss2Gold.id, currentSession.id, 0);
    insAssign.run(t2Id, subjectsMap.get('ENG')!, ss2Gold.id, currentSession.id, 0);
    insAssign.run(t2Id, subjectsMap.get('ICT')!, ss2Gold.id, currentSession.id, 0);
    insAssign.run(t2Id, subjectsMap.get('MTH')!, ss1Gold.id, currentSession.id, 1);

    // Sample Students
    const insStudent = db.prepare(`
      INSERT INTO students (user_id, admission_number, first_name, last_name, middle_name, gender, date_of_birth, passport_url, guardian_name, guardian_phone, guardian_email, address, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, 1, 1)
    `);

    const stu1UserId = Number(
      insUser.run('chinedu.okafor@student.dominionchild.edu.ng', 'DCSS/2025/001', hashSecret('Student@2026!'), 'Chinedu Emmanuel Okafor', roleMap.get('student')!).lastInsertRowid
    );
    const stu1Id = Number(
      insStudent.run(stu1UserId, 'DCSS/2025/001', 'Chinedu', 'Okafor', 'Emmanuel', 'Male', '2010-04-12', 'Engr. Kenneth Okafor', '+2348023001122', 'k.okafor@example.com', '12 Okehi Road, Etche, Rivers State').lastInsertRowid
    );

    const stu2UserId = Number(
      insUser.run('zainab.bello@student.dominionchild.edu.ng', 'DCSS/2025/002', hashSecret('Student@2026!'), 'Zainab Hauwa Bello', roleMap.get('student')!).lastInsertRowid
    );
    const stu2Id = Number(
      insStudent.run(stu2UserId, 'DCSS/2025/002', 'Zainab', 'Bello', 'Hauwa', 'Female', '2010-08-23', 'Dr. Musa Bello', '+2348091112233', 'm.bello@example.com', '8 Chokocho Road, Etche, Rivers State').lastInsertRowid
    );

    const stu3UserId = Number(
      insUser.run('tolu.adekunle@student.dominionchild.edu.ng', 'DCSS/2025/003', hashSecret('Student@2026!'), 'Toluwanimi Grace Adekunle', roleMap.get('student')!).lastInsertRowid
    );
    const stu3Id = Number(
      insStudent.run(stu3UserId, 'DCSS/2025/003', 'Toluwanimi', 'Adekunle', 'Grace', 'Female', '2011-01-19', 'Mrs. Funke Adekunle', '+2348054445566', 'f.adekunle@example.com', '15 Ulakwo Avenue, Etche, Rivers State').lastInsertRowid
    );

    // Enroll all 3 in SS 2 Gold (First Term & Second Term 2026/2027)
    const insEnroll = db.prepare(`
      INSERT INTO student_enrollments (student_id, class_arm_id, session_id, term_id, attendance_present, attendance_total, promotion_status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const termId of [firstTerm.id, secondTerm.id]) {
      insEnroll.run(stu1Id, ss2Gold.id, currentSession.id, termId, 58, 60, '');
      insEnroll.run(stu2Id, ss2Gold.id, currentSession.id, termId, 56, 60, '');
      insEnroll.run(stu3Id, ss2Gold.id, currentSession.id, termId, 55, 60, '');
    }

    // Seed published results for First Term 2026/2027 so Student Portal & Admin Reports work immediately
    const insRes = db.prepare(`
      INSERT INTO results (student_id, subject_id, class_arm_id, session_id, term_id, teacher_id, ca_score, exam_score, total_score, grade, remark, status, submitted_at, approved_by, approved_at, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, datetime('now'), datetime('now'))
    `);

    const gradeLookup = (total: number): { grade: string; remark: string } => {
      if (total >= 75) return { grade: 'A1', remark: 'Excellent' };
      if (total >= 70) return { grade: 'B2', remark: 'Very Good' };
      if (total >= 65) return { grade: 'B3', remark: 'Good' };
      if (total >= 60) return { grade: 'C4', remark: 'Credit' };
      if (total >= 55) return { grade: 'C5', remark: 'Credit' };
      if (total >= 50) return { grade: 'C6', remark: 'Credit' };
      if (total >= 45) return { grade: 'D7', remark: 'Pass' };
      if (total >= 40) return { grade: 'E8', remark: 'Fair' };
      return { grade: 'F9', remark: 'Needs Improvement' };
    };

    const sampleScores: Array<{ stuId: number; code: string; tId: number; ca: number; exam: number; status: string }> = [
      // Chinedu Okafor - Second Term (published)
      { stuId: stu1Id, code: 'MTH', tId: t2Id, ca: 36, exam: 52, status: 'published' },
      { stuId: stu1Id, code: 'ENG', tId: t2Id, ca: 32, exam: 46, status: 'published' },
      { stuId: stu1Id, code: 'PHY', tId: t1Id, ca: 35, exam: 49, status: 'published' },
      { stuId: stu1Id, code: 'CHM', tId: t1Id, ca: 38, exam: 54, status: 'published' },
      { stuId: stu1Id, code: 'BIO', tId: t1Id, ca: 31, exam: 44, status: 'published' },
      { stuId: stu1Id, code: 'ICT', tId: t2Id, ca: 37, exam: 51, status: 'published' },
      // Zainab Bello - Second Term (published)
      { stuId: stu2Id, code: 'MTH', tId: t2Id, ca: 34, exam: 48, status: 'published' },
      { stuId: stu2Id, code: 'ENG', tId: t2Id, ca: 36, exam: 51, status: 'published' },
      { stuId: stu2Id, code: 'PHY', tId: t1Id, ca: 30, exam: 43, status: 'published' },
      { stuId: stu2Id, code: 'CHM', tId: t1Id, ca: 33, exam: 46, status: 'published' },
      { stuId: stu2Id, code: 'BIO', tId: t1Id, ca: 35, exam: 49, status: 'published' },
      { stuId: stu2Id, code: 'ICT', tId: t2Id, ca: 32, exam: 45, status: 'published' },
      // Toluwanimi Adekunle - Second Term (submitted - awaiting admin approval)
      { stuId: stu3Id, code: 'MTH', tId: t2Id, ca: 29, exam: 41, status: 'submitted' },
      { stuId: stu3Id, code: 'ENG', tId: t2Id, ca: 34, exam: 47, status: 'published' },
      { stuId: stu3Id, code: 'PHY', tId: t1Id, ca: 28, exam: 39, status: 'published' },
      { stuId: stu3Id, code: 'CHM', tId: t1Id, ca: 30, exam: 42, status: 'submitted' },
    ];

    for (const row of sampleScores) {
      const total = row.ca + row.exam;
      const g = gradeLookup(total);
      insRes.run(
        row.stuId,
        subjectsMap.get(row.code)!,
        ss2Gold.id,
        currentSession.id,
        firstTerm.id,
        row.tId,
        row.ca,
        row.exam,
        total,
        g.grade,
        g.remark,
        row.status,
        schoolAdminId
      );
    }

    // Seed Result Comments for First Term 2026/2027
    const insComment = db.prepare(`
      INSERT INTO result_comments (student_id, session_id, term_id, class_teacher_comment, principal_comment, attendance_present, attendance_total, promotion_status, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insComment.run(
      stu1Id,
      currentSession.id,
      firstTerm.id,
      'Chinedu is an attentive, analytically gifted scholar who excels in laboratory inquiry and class leadership.',
      'An outstanding First Term result. Keep up this disciplined academic momentum.',
      58,
      60,
      'In Progress (First Term)',
      superAdminId
    );
    insComment.run(
      stu2Id,
      currentSession.id,
      firstTerm.id,
      'Zainab demonstrates strong articulation across humanities and steady progress in quantitative sciences.',
      'Commendable First Term performance. Maintain focus on Physics problem sets.',
      56,
      60,
      'In Progress (First Term)',
      superAdminId
    );

    // Seed sample Result Checking PINs (stored ONLY as scrypt hashes; plaintext demo PIN stored separately in dev-only hint)
    const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();
    const insPin = db.prepare(`
      INSERT INTO result_checking_pins (pin_hash, pin_prefix, student_id, session_id, term_id, max_uses, uses_count, expires_at, is_active, issued_by)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1, ?)
    `);
    const demoPin1 = 'DOM25001A9';
    const demoPin2 = 'DOM25002B7';
    insPin.run(hashSecret(demoPin1), demoPin1.slice(0, 4), stu1Id, currentSession.id, firstTerm.id, 10, expiresAt, schoolAdminId);
    insPin.run(hashSecret(demoPin2), demoPin2.slice(0, 4), stu2Id, currentSession.id, firstTerm.id, 10, expiresAt, schoolAdminId);

    // Store dev-only sample reference hint so evaluators can test the student portal cleanly
    db.prepare('INSERT OR REPLACE INTO school_settings (key, value) VALUES (?, ?)').run(
      '_dev_demo_pins',
      JSON.stringify({
        'DCSS/2025/001': demoPin1,
        'DCSS/2025/002': demoPin2,
      })
    );

    logAudit(
      { id: superAdminId, name: 'System Seed', role: 'super_admin' },
      'INITIAL_DEV_SEED',
      'system',
      'seed',
      { message: 'Seeded development sample accounts and academic records' },
      '127.0.0.1'
    );
  }

  // One-time idempotent migration for pre-existing local SQLite databases
  const migrated = db.prepare("SELECT value FROM internal_secrets WHERE key = 'migration_etche_2026_v1'").get();
  if (!migrated) {
    db.exec('BEGIN');
    try {
      const upSetting = db.prepare('INSERT OR REPLACE INTO school_settings (key, value) VALUES (?, ?)');
      const settingsUpdates: Record<string, string> = {
        founded_year: '',
        school_address: 'Okehi Road, Etche Local Government Area, Rivers State, Nigeria',
        campus_lat: '5.0420',
        campus_lng: '7.0560',
        hero_subtext: 'Located in Etche, Rivers State, Nigeria, Dominion Child Secondary School pairs rigorous Nigerian-British secondary scholarship with character formation, modern science laboratories, and disciplined mentorship.',
        hero_image_url: '/src/assets/images/ng_campus_courtyard_1796835733922.jpg',
        principal_name: 'Dr. (Mrs.) Ugonma Njoku',
        principal_credentials: 'Ph.D. Educational Leadership, M.Ed., B.Sc. (Hons)',
        principal_photo_url: '/src/assets/images/ng_principal_portrait_1796835749902.jpg',
        principal_message: 'At Dominion Child Secondary School, Etche, every young person is known by name, challenged by high expectations, and guided with steadfast care. Our mandate extends beyond examination excellence—we cultivate curiosity, civic responsibility, and moral courage so our graduates thrive at leading Nigerian and global universities and in public life.',
        about_overview: 'Dominion Child Secondary School is an independent co-educational secondary institution in Etche, Rivers State, Nigeria, serving Junior Secondary (JSS 1–3) and Senior Secondary (SS 1–3) learners. Our purpose-built campus houses air-conditioned classrooms, dedicated Physics, Chemistry, and Biology laboratories, an ICT & Robotics studio, a Heritage Library Commons, and regulation athletics grounds.',
        history_narrative: JSON.stringify([
          { year: 'Founding', title: 'Founding Charter in Etche', description: 'Established in Etche Local Government Area, Rivers State, with a clear mandate to deliver disciplined, holistic Nigerian secondary education.' },
          { year: 'Growth', title: 'Senior Secondary & WAEC/NECO Accreditation', description: 'Expanded into full Senior Secondary (SS 1–3) streams with WAEC and NECO accreditation and strong five-credit distinctions in Mathematics and English Language.' },
          { year: 'Campus', title: 'Science Wing & Digital Commons', description: 'Commissioned dedicated Physics, Chemistry, and Biology laboratories alongside our ICT studio and Heritage Library Commons.' },
          { year: 'Today', title: 'Integrated Academic & Result Portal', description: 'Launched our unified digital Student Result Management System for transparent, verifiable terminal assessments across the 2026/2027 academic session.' },
        ]),
        vision_statement: 'To be a benchmark Nigerian secondary academy in Rivers State renowned for producing intellectually fearless, ethically grounded, and globally competitive young leaders.',
        mission_statement: 'To deliver rigorous, learner-centered instruction across the sciences, humanities, and creative arts within an orderly environment anchored in discipline, accountability, and service.',
        management_team: JSON.stringify([
          { name: 'Dr. (Mrs.) Ugonma Njoku', role: 'Principal & Head of School', qualifications: 'Ph.D. Educational Leadership, M.Ed., B.Sc. (Hons)', bio: '22 years in Nigerian secondary school leadership, curriculum supervision, and WAEC examining.' },
          { name: 'Mr. Chukwuemeka Nwosu', role: 'Vice Principal (Academics)', qualifications: 'M.Sc. Applied Mathematics, PGDE', bio: 'Oversees timetable architecture, departmental quality assurance, and examination standards.' },
          { name: 'Mrs. Amina Ibrahim-Sule', role: 'Vice Principal (Administration & Pastoral)', qualifications: 'M.Ed. Guidance & Counselling', bio: 'Leads student welfare, pastoral care, co-curricular societies, and parent liaison.' },
          { name: 'Mr. Oluwaseun Ogunleye', role: 'School Bursar & Finance Director', qualifications: 'ACA, B.Sc. Accounting', bio: 'Directs institutional stewardship, tuition bursaries, and campus infrastructure planning.' },
        ]),
        school_calendar: JSON.stringify([
          { date: 'Sept 14, 2026', event: 'First Term 2026/2027 Resumption & Orientation', category: 'Term Dates' },
          { date: 'Oct 22–23, 2026', event: 'Mid-Term Open Day & Parent-Teacher Conferences', category: 'Academic' },
          { date: 'Dec 1–10, 2026', event: 'First Term Terminal Examinations', category: 'Examinations' },
          { date: 'Jan 11, 2027', event: 'Second Term Resumption', category: 'Term Dates' },
          { date: 'Apr 26, 2027', event: 'Third Term Resumption & Entrance Exam Window', category: 'Admissions' },
        ]),
        gallery_items: JSON.stringify([
          { title: 'Main Academic Courtyard', category: 'Campus', imageUrl: '/src/assets/images/ng_campus_courtyard_1796835733922.jpg', caption: 'Central academic quadrangle and classroom blocks in Etche, Rivers State.' },
          { title: 'Senior Chemistry & Microscopy Lab', category: 'Laboratories', imageUrl: '/src/assets/images/ng_science_lab_1796835734575.jpg', caption: 'SS 2 students conducting titration and optical microscopy practicals.' },
          { title: 'Heritage Library & Study Commons', category: 'Library', imageUrl: '/src/assets/images/ng_library_commons_1796835735512.jpg', caption: 'Quiet senior and junior reading tables and curated reference collection.' },
          { title: 'Championship Athletics Oval', category: 'Sports', imageUrl: '/src/assets/images/ng_sports_oval_1796835735275.jpg', caption: 'Inter-house track and field oval and natural grass football pitch.' },
        ]),
      };
      for (const [k, v] of Object.entries(settingsUpdates)) {
        upSetting.run(k, v);
      }

      db.prepare("UPDATE users SET full_name = 'Dr. (Mrs.) Ugonma Njoku' WHERE username = 'superadmin' AND is_demo = 1").run();

      // Remove STEM Olympiad announcement & update 2025/2026 Second Term announcement to 2026/2027 First Term
      db.prepare("DELETE FROM announcements WHERE title = 'Dominion Child Wins Regional STEM Laboratory Olympiad'").run();
      db.prepare(`
        UPDATE announcements
        SET title = 'First Term 2026/2027 Results Published on Student Portal',
            summary = 'Parents and students may now retrieve verified First Term 2026/2027 report sheets using their admission number and Bursary PIN.',
            content = 'Following academic board moderation, all approved First Term 2026/2027 examination results are live on the Dominion Child Student Portal. Students should obtain their official result-checking PIN slip from the Bursary or Class Registrar in Etche and verify their term report online.',
            image_url = '/src/assets/images/ng_library_commons_1796835735512.jpg',
            event_date = '2026-12-08'
        WHERE title = 'Second Term 2025/2026 Results Published on Student Portal'
      `).run();
      db.prepare(`
        UPDATE announcements
        SET image_url = '/src/assets/images/ng_campus_courtyard_1796835733922.jpg',
            summary = 'Applications are open for JSS 1, JSS 2, and SS 1 transfer candidates at our Etche, Rivers State campus.',
            content = 'Prospective families in Etche and across Rivers State are invited to complete the online Admissions Application. Academic merit scholarships are awarded to top scorers in Mathematics and English.'
        WHERE title = '2026/2027 Entrance Examination & Scholarship Screening Open'
      `).run();

      // Ensure 2026/2027 session and its First Term are active
      let sess2627 = db.prepare("SELECT id FROM academic_sessions WHERE name = '2026/2027'").get() as { id: number } | undefined;
      if (!sess2627) {
        const sRes = db.prepare('INSERT INTO academic_sessions (name, is_current) VALUES (?, 1)').run('2026/2027');
        sess2627 = { id: Number(sRes.lastInsertRowid) };
        const insTerm = db.prepare('INSERT INTO terms (session_id, name, term_order, is_current, resumption_date, next_term_begins) VALUES (?, ?, ?, ?, ?, ?)');
        insTerm.run(sess2627.id, 'First Term', 1, 1, '2026-09-14', '2027-01-11');
        insTerm.run(sess2627.id, 'Second Term', 2, 0, '2027-01-11', '2027-04-26');
        insTerm.run(sess2627.id, 'Third Term', 3, 0, '2027-04-26', '2027-09-13');
      }
      const firstTerm2627 = db.prepare("SELECT id FROM terms WHERE session_id = ? AND name = 'First Term'").get(sess2627.id) as { id: number } | undefined;

      db.prepare('UPDATE academic_sessions SET is_current = 0').run();
      db.prepare('UPDATE academic_sessions SET is_current = 1 WHERE id = ?').run(sess2627.id);
      if (firstTerm2627) {
        db.prepare('UPDATE terms SET is_current = 0').run();
        db.prepare('UPDATE terms SET is_current = 1 WHERE id = ?').run(firstTerm2627.id);

        // Migrate any existing dev sample data from 2025/2026 Second Term to 2026/2027 First Term
        const sess2526 = db.prepare("SELECT id FROM academic_sessions WHERE name = '2025/2026'").get() as { id: number } | undefined;
        if (sess2526) {
          const secondTerm2526 = db.prepare("SELECT id FROM terms WHERE session_id = ? AND name = 'Second Term'").get(sess2526.id) as { id: number } | undefined;
          const firstTerm2526 = db.prepare("SELECT id FROM terms WHERE session_id = ? AND name = 'First Term'").get(sess2526.id) as { id: number } | undefined;
          if (secondTerm2526) {
            db.prepare('UPDATE OR IGNORE student_enrollments SET session_id = ?, term_id = ? WHERE session_id = ? AND term_id = ? AND student_id IN (SELECT id FROM students WHERE is_demo = 1)').run(sess2627.id, firstTerm2627.id, sess2526.id, secondTerm2526.id);
            db.prepare('UPDATE OR IGNORE results SET session_id = ?, term_id = ? WHERE session_id = ? AND term_id = ? AND student_id IN (SELECT id FROM students WHERE is_demo = 1)').run(sess2627.id, firstTerm2627.id, sess2526.id, secondTerm2526.id);
            db.prepare('UPDATE OR IGNORE result_comments SET session_id = ?, term_id = ? WHERE session_id = ? AND term_id = ? AND student_id IN (SELECT id FROM students WHERE is_demo = 1)').run(sess2627.id, firstTerm2627.id, sess2526.id, secondTerm2526.id);
            db.prepare('UPDATE result_checking_pins SET session_id = ?, term_id = ? WHERE session_id = ? AND term_id = ? AND student_id IN (SELECT id FROM students WHERE is_demo = 1)').run(sess2627.id, firstTerm2627.id, sess2526.id, secondTerm2526.id);
          }
          if (firstTerm2526) {
            const secondTerm2627 = db.prepare("SELECT id FROM terms WHERE session_id = ? AND name = 'Second Term'").get(sess2627.id) as { id: number } | undefined;
            if (secondTerm2627) {
              db.prepare('UPDATE OR IGNORE student_enrollments SET session_id = ?, term_id = ? WHERE session_id = ? AND term_id = ? AND student_id IN (SELECT id FROM students WHERE is_demo = 1)').run(sess2627.id, secondTerm2627.id, sess2526.id, firstTerm2526.id);
            }
          }
          db.prepare('UPDATE OR IGNORE teacher_subject_assignments SET session_id = ? WHERE session_id = ? AND teacher_id IN (SELECT id FROM teachers WHERE is_demo = 1)').run(sess2627.id, sess2526.id);
        }
      }

      db.prepare("INSERT OR REPLACE INTO internal_secrets (key, value) VALUES ('migration_etche_2026_v1', 'done')").run();
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Migration etche_2026_v1 failed:', err);
    }
  }
}
