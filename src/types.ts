export type UserRole = 'super_admin' | 'school_admin' | 'teacher' | 'student';

export interface AuthUser {
  userId: number;
  role: UserRole;
  fullName: string;
  username: string;
  email: string | null;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  category: string;
  summary: string;
  content: string;
  image_url: string;
  event_date: string;
  is_published: number;
  is_pinned: number;
  created_at: string;
}

export interface PublicSiteData {
  settings: Record<string, string>;
  announcements: AnnouncementItem[];
  classes: Array<{ id: number; name: string; section: string; level_order: number }>;
  subjects: Array<{ id: number; code: string; name: string; department: string; is_core: number }>;
  sessions: Array<{ id: number; name: string; is_current: number }>;
  terms: Array<{
    id: number;
    session_id: number;
    name: string;
    term_order: number;
    is_current: number;
    resumption_date?: string;
    next_term_begins?: string;
  }>;
}

export interface GradingScaleRow {
  id: number;
  min_score: number;
  max_score: number;
  grade: string;
  description: string;
  remark: string;
  sort_order: number;
}

export interface ReportSheetData {
  school: {
    name: string;
    motto: string;
    address: string;
    phone: string;
    email: string;
    crestUrl: string;
    principalName: string;
  };
  student: {
    id: number;
    admissionNumber: string;
    fullName: string;
    firstName: string;
    lastName: string;
    middleName: string;
    gender: string;
    passportUrl: string;
    className: string;
    armName: string;
    section: string;
  };
  academic: {
    sessionName: string;
    termName: string;
    nextTermBegins: string;
    maxCa: number;
    maxExam: number;
  };
  attendance: {
    present: number;
    total: number;
  };
  results: Array<{
    id: number;
    subjectCode: string;
    subjectName: string;
    caScore: number;
    examScore: number;
    totalScore: number;
    grade: string;
    remark: string;
    status: string;
  }>;
  summary: {
    totalAggregate: number;
    maxObtainable: number;
    averageScore: number;
    subjectCount: number;
    subjectsPassed: number;
    classPosition: number | null;
    classTotalStudents: number | null;
    showPosition: boolean;
    promotionStatus: string;
  };
  remarks: {
    classTeacherComment: string;
    principalComment: string;
  };
  gradingScales: GradingScaleRow[];
}
