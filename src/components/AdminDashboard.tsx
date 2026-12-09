import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Megaphone,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import ChangePasswordModal from './ChangePasswordModal.tsx';
import ResultSheet from './ResultSheet.tsx';
import type { AnnouncementItem, AuthUser, GradingScaleRow, ReportSheetData } from '../types.ts';

interface AdminDashboardProps {
  user: AuthUser;
  schoolName: string;
  onRefreshPublicSite: () => void;
  onLogout: () => void;
}

type AdminSection =
  | 'overview'
  | 'students'
  | 'teachers'
  | 'academics'
  | 'results'
  | 'pins'
  | 'cms'
  | 'inquiries'
  | 'audit';

export default function AdminDashboard({
  user,
  schoolName,
  onRefreshPublicSite,
  onLogout,
}: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Overview
  const [overview, setOverview] = useState<any>(null);

  // Academic structure
  const [structure, setStructure] = useState<{
    sessions: any[];
    terms: any[];
    classes: any[];
    classArms: any[];
    subjects: any[];
    assessments: any[];
    gradingScales: GradingScaleRow[];
  } | null>(null);

  // Students
  const [students, setStudents] = useState<any[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [showStudentForm, setShowStudentForm] = useState(false);
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [stuForm, setStuForm] = useState({
    admissionNumber: '',
    firstName: '',
    lastName: '',
    middleName: '',
    gender: 'Female',
    dateOfBirth: '',
    passportUrl: '',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
    address: '',
    password: '',
    classArmId: '',
    sessionId: '',
    termId: '',
  });

  // Teachers
  const [teachers, setTeachers] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [tchForm, setTchForm] = useState({
    staffId: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    department: 'Science & Technology',
    qualification: '',
    password: '',
  });
  const [assignForm, setAssignForm] = useState({
    teacherId: '',
    subjectId: '',
    classArmId: '',
    sessionId: '',
    isClassTeacher: false,
  });

  // Academics & Grading
  const [newSessionName, setNewSessionName] = useState('');
  const [newArmForm, setNewArmForm] = useState({ classId: '', name: '', capacity: '35' });
  const [newSubjForm, setNewSubjForm] = useState({ code: '', name: '', department: 'Science & Technology', isCore: true });
  const [gradingDraft, setGradingDraft] = useState<{ maxCa: number; maxExam: number; scales: GradingScaleRow[] }>({
    maxCa: 40,
    maxExam: 60,
    scales: [],
  });

  // Results & Report Sheet
  const [resFilters, setResFilters] = useState({ sessionId: '', termId: '', classArmId: '', subjectId: '', status: '' });
  const [resultsList, setResultsList] = useState<any[]>([]);
  const [selectedResultIds, setSelectedResultIds] = useState<number[]>([]);
  const [reportTarget, setReportTarget] = useState({ studentId: '', sessionId: '', termId: '' });
  const [activeReport, setActiveReport] = useState<ReportSheetData | null>(null);
  const [remarkForm, setRemarkForm] = useState({
    classTeacherComment: '',
    principalComment: '',
    attendancePresent: '55',
    attendanceTotal: '60',
    promotionStatus: '',
  });

  // PINs
  const [pinsList, setPinsList] = useState<any[]>([]);
  const [pinGenForm, setPinGenForm] = useState({
    mode: 'single' as 'single' | 'arm',
    studentId: '',
    classArmId: '',
    sessionId: '',
    termId: '',
    maxUses: '5',
    expiryDays: '180',
  });
  const [newlyIssuedPins, setNewlyIssuedPins] = useState<any[]>([]);

  // CMS & Announcements
  const [cmsSettings, setCmsSettings] = useState<Record<string, string>>({});
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [annForm, setAnnForm] = useState({
    title: '',
    category: 'General',
    summary: '',
    content: '',
    imageUrl: '',
    eventDate: new Date().toISOString().slice(0, 10),
    isPinned: false,
  });

  // Inquiries & Admissions & Audit
  const [inquiries, setInquiries] = useState<any[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [teacherReset, setTeacherReset] = useState<{ id: number; name: string; staffId: string; password: string } | null>(null);

  useEffect(() => {
    loadInitialAdminData();
  }, []);

  async function loadInitialAdminData() {
    setLoading(true);
    try {
      const [ov, st] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch<any>('/api/admin/structure'),
      ]);
      setOverview(ov);
      setStructure(st);

      const ca = st.assessments?.find((a: any) => a.code === 'CA')?.max_score ?? 40;
      const ex = st.assessments?.find((a: any) => a.code === 'EXAM')?.max_score ?? 60;
      setGradingDraft({ maxCa: ca, maxExam: ex, scales: st.gradingScales || [] });

      const curSessId = String(ov.currentSession?.id || st.sessions?.[0]?.id || '');
      const curTermId = String(ov.currentTerm?.id || st.terms?.[0]?.id || '');
      setStuForm((f) => ({ ...f, sessionId: curSessId, termId: curTermId, classArmId: String(st.classArms?.[0]?.id || '') }));
      setAssignForm((f) => ({ ...f, sessionId: curSessId, classArmId: String(st.classArms?.[0]?.id || ''), subjectId: String(st.subjects?.[0]?.id || '') }));
      setResFilters((f) => ({ ...f, sessionId: curSessId, termId: curTermId }));
      setPinGenForm((f) => ({ ...f, sessionId: curSessId, termId: curTermId, classArmId: String(st.classArms?.[0]?.id || '') }));
      setReportTarget((f) => ({ ...f, sessionId: curSessId, termId: curTermId }));
      if (st.classes?.[0]) setNewArmForm((f) => ({ ...f, classId: String(st.classes[0].id) }));
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to load admin overview.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (section === 'overview') {
      apiFetch('/api/admin/overview').then(setOverview).catch(() => {});
    } else if (section === 'students') {
      loadStudents();
    } else if (section === 'teachers') {
      loadTeachers();
    } else if (section === 'results') {
      loadStudents();
      loadResults();
    } else if (section === 'pins') {
      loadStudents();
      loadPins();
    } else if (section === 'cms') {
      loadCms();
    } else if (section === 'inquiries') {
      loadInquiries();
    } else if (section === 'audit') {
      loadAudit();
    }
  }, [section]);

  async function loadStudents(searchOverride?: string) {
    const q = searchOverride !== undefined ? searchOverride : studentSearch;
    const data = await apiFetch<{ students: any[] }>(`/api/admin/students?search=${encodeURIComponent(q)}`);
    setStudents(data.students);
  }

  async function loadTeachers() {
    const data = await apiFetch<{ teachers: any[]; assignments: any[] }>('/api/admin/teachers');
    setTeachers(data.teachers);
    setAssignments(data.assignments);
  }

  async function loadResults(filtersOverride = resFilters) {
    const params = new URLSearchParams();
    if (filtersOverride.sessionId) params.set('sessionId', filtersOverride.sessionId);
    if (filtersOverride.termId) params.set('termId', filtersOverride.termId);
    if (filtersOverride.classArmId) params.set('classArmId', filtersOverride.classArmId);
    if (filtersOverride.subjectId) params.set('subjectId', filtersOverride.subjectId);
    if (filtersOverride.status) params.set('status', filtersOverride.status);
    const data = await apiFetch<{ results: any[] }>(`/api/admin/results?${params.toString()}`);
    setResultsList(data.results);
    setSelectedResultIds([]);
  }

  async function loadPins() {
    const data = await apiFetch<{ pins: any[] }>('/api/admin/pins');
    setPinsList(data.pins);
  }

  async function loadCms() {
    const [sRes, aRes] = await Promise.all([
      apiFetch<{ settings: Record<string, string> }>('/api/admin/settings'),
      apiFetch<{ announcements: AnnouncementItem[] }>('/api/admin/announcements'),
    ]);
    setCmsSettings(sRes.settings);
    setAnnouncements(aRes.announcements);
  }

  async function loadInquiries() {
    const data = await apiFetch<{ inquiries: any[]; admissions: any[] }>('/api/admin/inquiries');
    setInquiries(data.inquiries);
    setAdmissions(data.admissions);
  }

  async function loadAudit() {
    const data = await apiFetch<{ logs: any[] }>('/api/admin/audit-logs');
    setAuditLogs(data.logs);
  }

  function handlePassportUpload(e: ChangeEvent<HTMLInputElement>, target: 'student' | 'principal') {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1.4 * 1024 * 1024) {
      setBanner({ type: 'err', text: 'Image must be smaller than 1.4 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (target === 'student') {
        setStuForm((f) => ({ ...f, passportUrl: result }));
      } else {
        setCmsSettings((s) => ({ ...s, principal_photo_url: result }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      if (editingStudent) {
        await apiFetch(`/api/admin/students/${editingStudent.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            firstName: stuForm.firstName,
            lastName: stuForm.lastName,
            middleName: stuForm.middleName,
            gender: stuForm.gender,
            dateOfBirth: stuForm.dateOfBirth,
            passportUrl: stuForm.passportUrl,
            guardianName: stuForm.guardianName,
            guardianPhone: stuForm.guardianPhone,
            guardianEmail: stuForm.guardianEmail,
            address: stuForm.address,
            resetPassword: stuForm.password.trim() || undefined,
            classArmId: stuForm.classArmId ? Number(stuForm.classArmId) : undefined,
            sessionId: stuForm.sessionId ? Number(stuForm.sessionId) : undefined,
            termId: stuForm.termId ? Number(stuForm.termId) : undefined,
          }),
        });
        setBanner({ type: 'ok', text: stuForm.password.trim() ? 'Student record and password updated.' : 'Student record updated.' });
      } else {
        await apiFetch('/api/admin/students', {
          method: 'POST',
          body: JSON.stringify({
            ...stuForm,
            classArmId: stuForm.classArmId ? Number(stuForm.classArmId) : undefined,
            sessionId: stuForm.sessionId ? Number(stuForm.sessionId) : undefined,
            termId: stuForm.termId ? Number(stuForm.termId) : undefined,
          }),
        });
        setBanner({ type: 'ok', text: 'New student account created and enrolled.' });
      }
      setShowStudentForm(false);
      setEditingStudent(null);
      setStuForm((f) => ({
        ...f,
        admissionNumber: '',
        firstName: '',
        lastName: '',
        middleName: '',
        dateOfBirth: '',
        passportUrl: '',
        guardianName: '',
        guardianPhone: '',
        guardianEmail: '',
        address: '',
        password: '',
      }));
      loadStudents();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to save student.' });
    }
  }

  async function handleCreateTeacher(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await apiFetch('/api/admin/teachers', {
        method: 'POST',
        body: JSON.stringify(tchForm),
      });
      setBanner({ type: 'ok', text: 'Teacher registered successfully.' });
      setTchForm({
        staffId: '',
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        department: 'Science & Technology',
        qualification: '',
        password: '',
      });
      loadTeachers();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to register teacher.' });
    }
  }

  async function handleAssignSubject(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await apiFetch('/api/admin/assignments', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: Number(assignForm.teacherId),
          subjectId: Number(assignForm.subjectId),
          classArmId: Number(assignForm.classArmId),
          sessionId: Number(assignForm.sessionId),
          isClassTeacher: assignForm.isClassTeacher,
        }),
      });
      setBanner({ type: 'ok', text: 'Teacher assigned to subject and class arm.' });
      loadTeachers();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to assign subject.' });
    }
  }

  async function handleResultsTransition(action: 'approve' | 'publish' | 'reopen') {
    if (selectedResultIds.length === 0) return;
    setBanner(null);
    try {
      await apiFetch('/api/admin/results/transition', {
        method: 'POST',
        body: JSON.stringify({ resultIds: selectedResultIds, action }),
      });
      setBanner({ type: 'ok', text: `Updated ${selectedResultIds.length} result(s) (${action}).` });
      loadResults();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Transition failed.' });
    }
  }

  async function handleExportResultsCsv() {
    const params = new URLSearchParams();
    if (resFilters.sessionId) params.set('sessionId', resFilters.sessionId);
    if (resFilters.termId) params.set('termId', resFilters.termId);
    if (resFilters.classArmId) params.set('classArmId', resFilters.classArmId);
    const csv = await apiFetch<string>(`/api/admin/results/export?${params.toString()}`);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dominion-results-export.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleLoadStudentReport(stuId = reportTarget.studentId, sessId = reportTarget.sessionId, tId = reportTarget.termId) {
    if (!stuId || !sessId || !tId) return;
    setBanner(null);
    try {
      const data = await apiFetch<{ report: ReportSheetData }>(
        `/api/admin/report-sheet/${stuId}?sessionId=${sessId}&termId=${tId}`
      );
      setActiveReport(data.report);
      setRemarkForm({
        classTeacherComment: data.report.remarks.classTeacherComment || '',
        principalComment: data.report.remarks.principalComment || '',
        attendancePresent: String(data.report.attendance.present ?? 0),
        attendanceTotal: String(data.report.attendance.total ?? 60),
        promotionStatus: data.report.summary.promotionStatus || '',
      });
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Could not load report sheet.' });
    }
  }

  async function handleSaveReportRemarks(e: FormEvent) {
    e.preventDefault();
    if (!reportTarget.studentId || !reportTarget.sessionId || !reportTarget.termId) return;
    try {
      await apiFetch('/api/admin/results/comment', {
        method: 'PUT',
        body: JSON.stringify({
          studentId: Number(reportTarget.studentId),
          sessionId: Number(reportTarget.sessionId),
          termId: Number(reportTarget.termId),
          classTeacherComment: remarkForm.classTeacherComment,
          principalComment: remarkForm.principalComment,
          attendancePresent: Number(remarkForm.attendancePresent),
          attendanceTotal: Number(remarkForm.attendanceTotal),
          promotionStatus: remarkForm.promotionStatus,
        }),
      });
      setBanner({ type: 'ok', text: 'Remarks, attendance, and promotion status saved.' });
      handleLoadStudentReport();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to save remarks.' });
    }
  }

  async function handleGeneratePins(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    setNewlyIssuedPins([]);
    try {
      const payload: Record<string, any> = {
        sessionId: Number(pinGenForm.sessionId),
        termId: Number(pinGenForm.termId),
        maxUses: Number(pinGenForm.maxUses),
        expiryDays: Number(pinGenForm.expiryDays),
      };
      if (pinGenForm.mode === 'single') payload.studentId = Number(pinGenForm.studentId);
      else payload.classArmId = Number(pinGenForm.classArmId);

      const res = await apiFetch<{ issuedPins: any[] }>('/api/admin/pins/generate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNewlyIssuedPins(res.issuedPins);
      setBanner({
        type: 'ok',
        text: `Generated ${res.issuedPins.length} secure Result PIN(s). Copy or print them now—only hashes are retained in the database.`,
      });
      loadPins();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to generate PINs.' });
    }
  }

  async function handleSaveGrading(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await apiFetch('/api/admin/grading', {
        method: 'PUT',
        body: JSON.stringify(gradingDraft),
      });
      setBanner({ type: 'ok', text: 'Grading scale and assessment limits saved.' });
      loadInitialAdminData();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to save grading scale.' });
    }
  }

  async function handleSaveCms(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(cmsSettings),
      });
      setBanner({ type: 'ok', text: 'School website settings updated and published.' });
      onRefreshPublicSite();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to save CMS settings.' });
    }
  }

  async function handlePublishAnnouncement(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify(annForm),
      });
      setBanner({ type: 'ok', text: 'Announcement published to public website.' });
      setAnnForm({
        title: '',
        category: 'General',
        summary: '',
        content: '',
        imageUrl: '',
        eventDate: new Date().toISOString().slice(0, 10),
        isPinned: false,
      });
      loadCms();
      onRefreshPublicSite();
    } catch (err: any) {
      setBanner({ type: 'err', text: err.message || 'Failed to publish announcement.' });
    }
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'students', label: 'Students', icon: GraduationCap },
    { id: 'teachers', label: 'Teachers & Subjects', icon: Users },
    { id: 'academics', label: 'Classes & Grading', icon: BookOpen },
    { id: 'results', label: 'Results & Reports', icon: ClipboardList },
    { id: 'pins', label: 'Result PINs', icon: KeyRound },
    { id: 'cms', label: 'Website CMS & News', icon: Megaphone },
    { id: 'inquiries', label: 'Admissions & Inquiries', icon: Mail },
    { id: 'audit', label: 'Audit Logs', icon: ShieldAlert },
  ];

  const termsForFilter = useMemo(
    () => (structure?.terms || []).filter((t) => !resFilters.sessionId || String(t.session_id) === resFilters.sessionId),
    [structure, resFilters.sessionId]
  );

  return (
    <div className="min-h-screen bg-[#FBF9F5] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside
        className={`no-print lg:w-64 bg-[#0F2447] text-stone-200 shrink-0 flex flex-col ${
          mobileNavOpen ? 'block' : 'hidden lg:flex'
        }`}
      >
        <div className="px-5 py-5 border-b border-[#1E3A6D]">
          <p className="text-[11px] uppercase tracking-wider text-amber-200/90 font-medium">Admin Console</p>
          <p className="font-display text-lg font-bold text-white truncate mt-0.5">{schoolName}</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-md transition-colors text-left ${
                  active ? 'bg-white text-[#0F2447]' : 'text-stone-300 hover:bg-[#173568] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1E3A6D] text-xs space-y-2">
          <div>
            <p className="font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-stone-400 capitalize">{user.role.replace('_', ' ')}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-amber-100 border border-[#2C4F8D] rounded hover:bg-[#173568]"
          >
            <KeyRound className="w-3.5 h-3.5" /> Change Password
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-[#173568] rounded hover:bg-[#1E4484]"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-stone-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden p-2 rounded border border-stone-200 text-stone-700"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#0F2447]">
              {navItems.find((i) => i.id === section)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-xs text-stone-600 hidden sm:block">
              Active Term:{' '}
              <strong className="text-[#0F2447]">
                {overview?.currentSession?.name || '—'} · {overview?.currentTerm?.name || '—'}
              </strong>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2447] bg-[#F3EFE7] border border-stone-300 rounded-md hover:bg-stone-200"
            >
              <KeyRound className="w-3.5 h-3.5" /> Change Password
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {banner && (
            <div
              className={`no-print p-3.5 rounded-md border text-xs flex items-center justify-between gap-3 ${
                banner.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-[#14532D]'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {banner.text}
              </span>
              <button type="button" onClick={() => setBanner(null)} className="text-stone-500 hover:text-stone-900">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {loading && !overview ? (
            <div className="bg-white border border-stone-200 rounded-lg p-12 text-center text-sm text-stone-500">
              Loading administrator workspace...
            </div>
          ) : null}

          {/* ==================== OVERVIEW ==================== */}
          {section === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  ['Active Students', overview.metrics.totalStudents, `${overview.metrics.demoStudents} sample dev record(s)`],
                  ['Active Teachers', overview.metrics.totalTeachers, 'Assigned across JSS & SS'],
                  ['Pending Approvals', overview.metrics.pendingApprovals, 'Teacher submissions awaiting review'],
                  ['Published Results', overview.metrics.publishedResults, `${overview.metrics.activePins} active result PINs`],
                ].map(([label, val, sub], idx) => (
                  <div key={idx} className="bg-white border border-stone-200 rounded-lg p-5">
                    <p className="text-xs text-stone-500">{label}</p>
                    <p className="font-mono text-2xl font-bold text-[#0F2447] tabular-nums mt-1">{val}</p>
                    <p className="text-[11px] text-stone-500 mt-1">{sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-3">
                  <h2 className="font-display text-lg font-bold text-[#0F2447]">Admissions & Public Inquiries</h2>
                  <p className="text-xs text-stone-600">
                    Pending Admissions Applications:{' '}
                    <strong className="font-mono text-stone-900">{overview.metrics.pendingAdmissions}</strong>
                  </p>
                  <p className="text-xs text-stone-600">
                    Unread Contact Inquiries:{' '}
                    <strong className="font-mono text-stone-900">{overview.metrics.newInquiries}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('inquiries')}
                    className="text-xs font-semibold text-[#0F2447] hover:underline"
                  >
                    Review Applications & Inquiries →
                  </button>
                </div>

                <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-3">
                  <h2 className="font-display text-lg font-bold text-[#0F2447]">Quick Academic Actions</h2>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSection('results')}
                      className="px-3 py-2 text-xs font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568]"
                    >
                      Moderate Results
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('pins')}
                      className="px-3 py-2 text-xs font-medium text-[#0F2447] bg-[#F3EFE7] border border-stone-300 rounded-md hover:bg-stone-200"
                    >
                      Generate Result PINs
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('students')}
                      className="px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-md hover:bg-stone-50"
                    >
                      Register Student
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== STUDENTS ==================== */}
          {section === 'students' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                  <input
                    placeholder="Search by admission no, name, or guardian..."
                    value={studentSearch}
                    onChange={(e) => {
                      setStudentSearch(e.target.value);
                      loadStudents(e.target.value);
                    }}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingStudent(null);
                    setStuForm((f) => ({
                      ...f,
                      admissionNumber: '',
                      firstName: '',
                      lastName: '',
                      middleName: '',
                      dateOfBirth: '',
                      passportUrl: '',
                      guardianName: '',
                      guardianPhone: '',
                      guardianEmail: '',
                      address: '',
                      password: '',
                    }));
                    setShowStudentForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568]"
                >
                  <Plus className="w-4 h-4" /> Register New Student
                </button>
              </div>

              {showStudentForm && (
                <form onSubmit={handleSaveStudent} className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                    <h2 className="font-display text-lg font-bold text-[#0F2447]">
                      {editingStudent ? `Edit Student (${editingStudent.admission_number})` : 'Register New Student'}
                    </h2>
                    <button type="button" onClick={() => setShowStudentForm(false)} className="text-xs text-stone-500">
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    {!editingStudent && (
                      <div>
                        <label className="block font-medium text-stone-700 mb-1">Admission Number *</label>
                        <input
                          required
                          placeholder="e.g. DCSS/2026/014"
                          value={stuForm.admissionNumber}
                          onChange={(e) => setStuForm({ ...stuForm, admissionNumber: e.target.value })}
                          className="w-full px-3 py-2 border border-stone-300 rounded font-mono"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">First Name *</label>
                      <input
                        required
                        value={stuForm.firstName}
                        onChange={(e) => setStuForm({ ...stuForm, firstName: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Last Name *</label>
                      <input
                        required
                        value={stuForm.lastName}
                        onChange={(e) => setStuForm({ ...stuForm, lastName: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Middle Name</label>
                      <input
                        value={stuForm.middleName}
                        onChange={(e) => setStuForm({ ...stuForm, middleName: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Gender *</label>
                      <select
                        value={stuForm.gender}
                        onChange={(e) => setStuForm({ ...stuForm, gender: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded bg-white"
                      >
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Date of Birth</label>
                      <input
                        type="date"
                        value={stuForm.dateOfBirth}
                        onChange={(e) => setStuForm({ ...stuForm, dateOfBirth: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Guardian Full Name *</label>
                      <input
                        required
                        value={stuForm.guardianName}
                        onChange={(e) => setStuForm({ ...stuForm, guardianName: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Guardian Phone *</label>
                      <input
                        required
                        value={stuForm.guardianPhone}
                        onChange={(e) => setStuForm({ ...stuForm, guardianPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Enroll Class & Arm</label>
                      <select
                        value={stuForm.classArmId}
                        onChange={(e) => setStuForm({ ...stuForm, classArmId: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded bg-white"
                      >
                        <option value="">Select Arm</option>
                        {structure?.classArms.map((ca) => (
                          <option key={ca.id} value={ca.id}>
                            {ca.class_name} {ca.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">
                        {editingStudent ? 'Reset Portal Password (Optional)' : 'Initial Portal Password *'}
                      </label>
                      <input
                        required={!editingStudent}
                        minLength={6}
                        type="password"
                        placeholder={editingStudent ? 'Leave blank to keep current password' : 'Set initial password (min 6 chars)'}
                        value={stuForm.password}
                        onChange={(e) => setStuForm({ ...stuForm, password: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-stone-700 mb-1">Passport Photograph (PNG/JPEG/WebP)</label>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 rounded cursor-pointer bg-[#F3EFE7] hover:bg-stone-200">
                          <Upload className="w-3.5 h-3.5" /> Upload Passport Photo
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => handlePassportUpload(e, 'student')}
                            className="hidden"
                          />
                        </label>
                        {stuForm.passportUrl && (
                          <img
                            src={stuForm.passportUrl}
                            alt="Passport Preview"
                            className="w-10 h-12 object-cover rounded border border-stone-300"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-medium text-white bg-[#0F2447] rounded hover:bg-[#173568]"
                    >
                      {editingStudent ? 'Save Changes' : 'Create Student Account'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="text-left py-3 px-4 font-semibold">Admission No</th>
                      <th className="text-left py-3 px-4 font-semibold">Student Name</th>
                      <th className="text-left py-3 px-4 font-semibold">Class & Arm</th>
                      <th className="text-left py-3 px-4 font-semibold">Guardian</th>
                      <th className="text-left py-3 px-4 font-semibold">Status</th>
                      <th className="text-right py-3 px-4 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {students.map((s) => (
                      <tr key={s.id} className="hover:bg-stone-50/70">
                        <td className="py-2.5 px-4 font-mono text-stone-800 tabular-nums">
                          {s.admission_number}
                          {s.is_demo === 1 && <span className="ml-2 text-[10px] text-[#8C6229]">(Sample)</span>}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-stone-900">
                          {s.last_name}, {s.first_name}
                        </td>
                        <td className="py-2.5 px-4 text-stone-700">
                          {s.enrollment ? `${s.enrollment.class_name} ${s.enrollment.arm_name}` : 'Unenrolled'}
                        </td>
                        <td className="py-2.5 px-4 text-stone-600">
                          {s.guardian_name} · {s.guardian_phone}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className={s.is_active ? 'text-[#14532D] font-medium' : 'text-red-700 font-medium'}>
                            {s.is_active ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudent(s);
                              setStuForm({
                                admissionNumber: s.admission_number,
                                firstName: s.first_name,
                                lastName: s.last_name,
                                middleName: s.middle_name || '',
                                gender: s.gender,
                                dateOfBirth: s.date_of_birth || '',
                                passportUrl: s.passport_url || '',
                                guardianName: s.guardian_name,
                                guardianPhone: s.guardian_phone,
                                guardianEmail: s.guardian_email || '',
                                address: s.address || '',
                                password: '',
                                classArmId: s.enrollment ? String(s.enrollment.class_arm_id) : '',
                                sessionId: String(overview?.currentSession?.id || ''),
                                termId: String(overview?.currentTerm?.id || ''),
                              });
                              setShowStudentForm(true);
                            }}
                            className="text-[#0F2447] font-medium hover:underline"
                          >
                            Edit / Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSection('results');
                              setReportTarget((rt) => ({ ...rt, studentId: String(s.id) }));
                              handleLoadStudentReport(String(s.id), reportTarget.sessionId, reportTarget.termId);
                            }}
                            className="text-[#8C6229] font-medium hover:underline"
                          >
                            Report
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmModal({
                                title: s.is_active ? 'Deactivate Student' : 'Reactivate Student',
                                message: `Confirm ${s.is_active ? 'deactivating' : 'reactivating'} ${s.first_name} ${s.last_name} (${s.admission_number})?`,
                                onConfirm: async () => {
                                  await apiFetch(`/api/admin/students/${s.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ isActive: s.is_active !== 1 }),
                                  });
                                  loadStudents();
                                },
                              })
                            }
                            className="text-stone-600 hover:text-red-700 font-medium"
                          >
                            {s.is_active ? 'Deactivate' : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== TEACHERS & ASSIGNMENTS ==================== */}
          {section === 'teachers' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleCreateTeacher} className="bg-white border border-stone-200 rounded-lg p-6 space-y-3 text-xs">
                  <h2 className="font-display text-lg font-bold text-[#0F2447]">Register Teacher</h2>
                  <div className="grid grid-cols-2 gap-3">
                    <input required placeholder="Staff ID (e.g. DCSS-TCH-05)" value={tchForm.staffId} onChange={(e) => setTchForm({ ...tchForm, staffId: e.target.value })} className="px-3 py-2 border border-stone-300 rounded font-mono" />
                    <input required placeholder="Department" value={tchForm.department} onChange={(e) => setTchForm({ ...tchForm, department: e.target.value })} className="px-3 py-2 border border-stone-300 rounded" />
                    <input required placeholder="First Name" value={tchForm.firstName} onChange={(e) => setTchForm({ ...tchForm, firstName: e.target.value })} className="px-3 py-2 border border-stone-300 rounded" />
                    <input required placeholder="Last Name" value={tchForm.lastName} onChange={(e) => setTchForm({ ...tchForm, lastName: e.target.value })} className="px-3 py-2 border border-stone-300 rounded" />
                    <input required type="email" placeholder="Official Email" value={tchForm.email} onChange={(e) => setTchForm({ ...tchForm, email: e.target.value })} className="px-3 py-2 border border-stone-300 rounded" />
                    <input required placeholder="Phone Number" value={tchForm.phone} onChange={(e) => setTchForm({ ...tchForm, phone: e.target.value })} className="px-3 py-2 border border-stone-300 rounded" />
                    <input placeholder="Qualifications" value={tchForm.qualification} onChange={(e) => setTchForm({ ...tchForm, qualification: e.target.value })} className="px-3 py-2 border border-stone-300 rounded" />
                    <input required minLength={6} type="password" placeholder="Set Teacher Password (min 6 chars)" value={tchForm.password} onChange={(e) => setTchForm({ ...tchForm, password: e.target.value })} className="px-3 py-2 border border-stone-300 rounded font-mono" />
                  </div>
                  <button type="submit" className="px-4 py-2 font-medium text-white bg-[#0F2447] rounded hover:bg-[#173568]">
                    Register Teacher
                  </button>
                </form>

                <form onSubmit={handleAssignSubject} className="bg-white border border-stone-200 rounded-lg p-6 space-y-3 text-xs">
                  <h2 className="font-display text-lg font-bold text-[#0F2447]">Assign Class & Subject</h2>
                  <div className="grid grid-cols-2 gap-3">
                    <select required value={assignForm.teacherId} onChange={(e) => setAssignForm({ ...assignForm, teacherId: e.target.value })} className="px-3 py-2 border border-stone-300 rounded bg-white">
                      <option value="">Select Teacher</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.last_name}, {t.first_name} ({t.staff_id})
                        </option>
                      ))}
                    </select>
                    <select required value={assignForm.subjectId} onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })} className="px-3 py-2 border border-stone-300 rounded bg-white">
                      {structure?.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name} ({sub.code})
                        </option>
                      ))}
                    </select>
                    <select required value={assignForm.classArmId} onChange={(e) => setAssignForm({ ...assignForm, classArmId: e.target.value })} className="px-3 py-2 border border-stone-300 rounded bg-white">
                      {structure?.classArms.map((ca) => (
                        <option key={ca.id} value={ca.id}>
                          {ca.class_name} {ca.name}
                        </option>
                      ))}
                    </select>
                    <select required value={assignForm.sessionId} onChange={(e) => setAssignForm({ ...assignForm, sessionId: e.target.value })} className="px-3 py-2 border border-stone-300 rounded bg-white">
                      {structure?.sessions.map((ses) => (
                        <option key={ses.id} value={ses.id}>
                          {ses.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-stone-700 pt-1">
                    <input
                      type="checkbox"
                      checked={assignForm.isClassTeacher}
                      onChange={(e) => setAssignForm({ ...assignForm, isClassTeacher: e.target.checked })}
                    />
                    Designate as Form / Class Teacher for this arm
                  </label>
                  <button type="submit" className="px-4 py-2 font-medium text-white bg-[#0F2447] rounded hover:bg-[#173568]">
                    Assign Subject
                  </button>
                </form>
              </div>

              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-stone-200 font-display text-base font-bold text-[#0F2447]">
                  Active Subject Assignments
                </div>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="text-left py-2.5 px-4">Teacher</th>
                      <th className="text-left py-2.5 px-4">Subject</th>
                      <th className="text-left py-2.5 px-4">Class & Arm</th>
                      <th className="text-left py-2.5 px-4">Session</th>
                      <th className="text-left py-2.5 px-4">Role</th>
                      <th className="text-right py-2.5 px-4">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {assignments.map((a) => {
                      const tch = teachers.find((t) => t.id === a.teacher_id);
                      return (
                        <tr key={a.id}>
                          <td className="py-2.5 px-4 font-medium">{tch ? `${tch.last_name}, ${tch.first_name}` : a.teacher_id}</td>
                          <td className="py-2.5 px-4">{a.subject_name} ({a.subject_code})</td>
                          <td className="py-2.5 px-4">{a.class_name} {a.arm_name}</td>
                          <td className="py-2.5 px-4 font-mono">{a.session_name}</td>
                          <td className="py-2.5 px-4">{a.is_class_teacher ? 'Class Teacher + Subject' : 'Subject Teacher'}</td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/assignments/${a.id}`, { method: 'DELETE' });
                                loadTeachers();
                              }}
                              className="text-red-700 hover:underline"
                            >
                              Unassign
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-stone-200 font-display text-base font-bold text-[#0F2447]">
                  Registered Teachers ({teachers.length})
                </div>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="text-left py-2.5 px-4">Staff ID</th>
                      <th className="text-left py-2.5 px-4">Name</th>
                      <th className="text-left py-2.5 px-4">Email</th>
                      <th className="text-left py-2.5 px-4">Department</th>
                      <th className="text-left py-2.5 px-4">Status</th>
                      <th className="text-right py-2.5 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {teachers.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-4 font-mono">{t.staff_id}</td>
                        <td className="py-2.5 px-4 font-medium">{t.last_name}, {t.first_name}</td>
                        <td className="py-2.5 px-4 text-stone-600">{t.email}</td>
                        <td className="py-2.5 px-4 text-stone-600">{t.department}</td>
                        <td className="py-2.5 px-4">
                          <span className={t.is_active ? 'text-[#14532D] font-medium' : 'text-red-700 font-medium'}>
                            {t.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setTeacherReset({
                                id: t.id,
                                name: `${t.first_name} ${t.last_name}`,
                                staffId: t.staff_id,
                                password: '',
                              })
                            }
                            className="text-[#0F2447] font-medium hover:underline"
                          >
                            Reset Password
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/teachers/${t.id}/toggle`, { method: 'PATCH' });
                              loadTeachers();
                            }}
                            className="text-stone-600 hover:text-red-700 font-medium"
                          >
                            {t.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== CLASSES, SESSIONS & GRADING ==================== */}
          {section === 'academics' && structure && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
                {/* Academic Sessions & Terms */}
                <div className="bg-white border border-stone-200 rounded-lg p-5 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F2447]">Academic Sessions & Terms</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiFetch('/api/admin/sessions', {
                        method: 'POST',
                        body: JSON.stringify({ name: newSessionName, setCurrent: true }),
                      });
                      setNewSessionName('');
                      loadInitialAdminData();
                      setBanner({ type: 'ok', text: 'Academic session created.' });
                    }}
                    className="flex gap-2"
                  >
                    <input
                      required
                      placeholder="e.g. 2026/2027"
                      value={newSessionName}
                      onChange={(e) => setNewSessionName(e.target.value)}
                      className="flex-1 px-3 py-2 border border-stone-300 rounded font-mono"
                    />
                    <button type="submit" className="px-3 py-2 bg-[#0F2447] text-white rounded font-medium">
                      Add
                    </button>
                  </form>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {structure.terms.map((t) => {
                      const ses = structure.sessions.find((s) => s.id === t.session_id);
                      return (
                        <div key={t.id} className="flex items-center justify-between border border-stone-200 rounded px-3 py-2">
                          <span>
                            <strong className="font-mono">{ses?.name}</strong> · {t.name}
                          </span>
                          {t.is_current ? (
                            <span className="text-[#14532D] font-semibold">Current</span>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/terms/${t.id}/activate`, { method: 'PATCH' });
                                loadInitialAdminData();
                              }}
                              className="text-[#0F2447] hover:underline font-medium"
                            >
                              Set Active
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Class Arms */}
                <div className="bg-white border border-stone-200 rounded-lg p-5 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F2447]">Classes & Arms</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiFetch('/api/admin/class-arms', {
                        method: 'POST',
                        body: JSON.stringify({
                          classId: Number(newArmForm.classId),
                          name: newArmForm.name,
                          capacity: Number(newArmForm.capacity),
                        }),
                      });
                      setNewArmForm({ ...newArmForm, name: '' });
                      loadInitialAdminData();
                    }}
                    className="flex gap-2"
                  >
                    <select
                      value={newArmForm.classId}
                      onChange={(e) => setNewArmForm({ ...newArmForm, classId: e.target.value })}
                      className="px-2 py-2 border border-stone-300 rounded bg-white"
                    >
                      {structure.classes.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <input
                      required
                      placeholder="Arm (e.g. Emerald)"
                      value={newArmForm.name}
                      onChange={(e) => setNewArmForm({ ...newArmForm, name: e.target.value })}
                      className="flex-1 px-3 py-2 border border-stone-300 rounded"
                    />
                    <button type="submit" className="px-3 py-2 bg-[#0F2447] text-white rounded font-medium">
                      Add
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-2">
                    {structure.classArms.map((ca) => (
                      <span key={ca.id} className="px-2.5 py-1 border border-stone-200 bg-[#FBF9F5] rounded text-stone-800">
                        {ca.class_name} {ca.name}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Subjects */}
                <div className="bg-white border border-stone-200 rounded-lg p-5 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F2447]">Subjects Catalog</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiFetch('/api/admin/subjects', {
                        method: 'POST',
                        body: JSON.stringify(newSubjForm),
                      });
                      setNewSubjForm({ ...newSubjForm, code: '', name: '' });
                      loadInitialAdminData();
                    }}
                    className="space-y-2"
                  >
                    <div className="flex gap-2">
                      <input required placeholder="Code (GEO)" value={newSubjForm.code} onChange={(e) => setNewSubjForm({ ...newSubjForm, code: e.target.value })} className="w-24 px-2.5 py-2 border border-stone-300 rounded font-mono uppercase" />
                      <input required placeholder="Subject Name" value={newSubjForm.name} onChange={(e) => setNewSubjForm({ ...newSubjForm, name: e.target.value })} className="flex-1 px-2.5 py-2 border border-stone-300 rounded" />
                    </div>
                    <div className="flex gap-2">
                      <input required placeholder="Department" value={newSubjForm.department} onChange={(e) => setNewSubjForm({ ...newSubjForm, department: e.target.value })} className="flex-1 px-2.5 py-2 border border-stone-300 rounded" />
                      <button type="submit" className="px-3 py-2 bg-[#0F2447] text-white rounded font-medium">Add</button>
                    </div>
                  </form>
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {structure.subjects.map((sub) => (
                      <div key={sub.id} className="flex justify-between py-1 border-b border-stone-100">
                        <span>{sub.name}</span>
                        <span className="font-mono text-stone-500">{sub.code}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Editable Grading System */}
              <form onSubmit={handleSaveGrading} className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0F2447]">Editable Grading System & Assessment Weights</h2>
                    <p className="text-xs text-stone-500">CA + Exam maximum marks must sum to 100.</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <label className="flex items-center gap-1.5">
                      CA Max:
                      <input
                        type="number"
                        value={gradingDraft.maxCa}
                        onChange={(e) => setGradingDraft({ ...gradingDraft, maxCa: Number(e.target.value) })}
                        className="w-16 px-2 py-1 border border-stone-300 rounded font-mono"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      Exam Max:
                      <input
                        type="number"
                        value={gradingDraft.maxExam}
                        onChange={(e) => setGradingDraft({ ...gradingDraft, maxExam: Number(e.target.value) })}
                        className="w-16 px-2 py-1 border border-stone-300 rounded font-mono"
                      />
                    </label>
                    <button type="submit" className="px-4 py-2 text-white bg-[#0F2447] rounded font-medium hover:bg-[#173568]">
                      Save Grading Rules
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                        <th className="py-2 px-3 text-left">Min Score</th>
                        <th className="py-2 px-3 text-left">Max Score</th>
                        <th className="py-2 px-3 text-left">Grade</th>
                        <th className="py-2 px-3 text-left">Description</th>
                        <th className="py-2 px-3 text-left">Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {gradingDraft.scales.map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3">
                            <input type="number" step="0.01" value={row.min_score} onChange={(e) => {
                              const next = [...gradingDraft.scales];
                              next[idx] = { ...row, min_score: Number(e.target.value) };
                              setGradingDraft({ ...gradingDraft, scales: next });
                            }} className="w-20 px-2 py-1 border border-stone-300 rounded font-mono" />
                          </td>
                          <td className="py-2 px-3">
                            <input type="number" step="0.01" value={row.max_score} onChange={(e) => {
                              const next = [...gradingDraft.scales];
                              next[idx] = { ...row, max_score: Number(e.target.value) };
                              setGradingDraft({ ...gradingDraft, scales: next });
                            }} className="w-20 px-2 py-1 border border-stone-300 rounded font-mono" />
                          </td>
                          <td className="py-2 px-3">
                            <input value={row.grade} onChange={(e) => {
                              const next = [...gradingDraft.scales];
                              next[idx] = { ...row, grade: e.target.value };
                              setGradingDraft({ ...gradingDraft, scales: next });
                            }} className="w-16 px-2 py-1 border border-stone-300 rounded font-mono font-bold" />
                          </td>
                          <td className="py-2 px-3">
                            <input value={row.description} onChange={(e) => {
                              const next = [...gradingDraft.scales];
                              next[idx] = { ...row, description: e.target.value };
                              setGradingDraft({ ...gradingDraft, scales: next });
                            }} className="w-full px-2 py-1 border border-stone-300 rounded" />
                          </td>
                          <td className="py-2 px-3">
                            <input value={row.remark} onChange={(e) => {
                              const next = [...gradingDraft.scales];
                              next[idx] = { ...row, remark: e.target.value };
                              setGradingDraft({ ...gradingDraft, scales: next });
                            }} className="w-full px-2 py-1 border border-stone-300 rounded" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </form>
            </div>
          )}

          {/* ==================== RESULTS MODERATION & REPORTS ==================== */}
          {section === 'results' && structure && (
            <div className="space-y-6">
              {/* Filter Bar */}
              <div className="no-print bg-white border border-stone-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Session</label>
                  <select value={resFilters.sessionId} onChange={(e) => {
                    const next = { ...resFilters, sessionId: e.target.value };
                    setResFilters(next);
                    loadResults(next);
                  }} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                    <option value="">All Sessions</option>
                    {structure.sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Term</label>
                  <select value={resFilters.termId} onChange={(e) => {
                    const next = { ...resFilters, termId: e.target.value };
                    setResFilters(next);
                    loadResults(next);
                  }} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                    <option value="">All Terms</option>
                    {termsForFilter.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Class & Arm</label>
                  <select value={resFilters.classArmId} onChange={(e) => {
                    const next = { ...resFilters, classArmId: e.target.value };
                    setResFilters(next);
                    loadResults(next);
                  }} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                    <option value="">All Classes</option>
                    {structure.classArms.map((ca) => <option key={ca.id} value={ca.id}>{ca.class_name} {ca.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Status</label>
                  <select value={resFilters.status} onChange={(e) => {
                    const next = { ...resFilters, status: e.target.value };
                    setResFilters(next);
                    loadResults(next);
                  }} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                    <option value="">All Statuses</option>
                    <option value="draft">Draft</option>
                    <option value="submitted">Submitted (Pending)</option>
                    <option value="approved">Approved</option>
                    <option value="published">Published</option>
                  </select>
                </div>
                <div className="lg:col-span-2 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={handleExportResultsCsv} className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 rounded bg-white hover:bg-stone-50 font-medium">
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#F3EFE7] border border-stone-200 rounded-lg px-4 py-3 text-xs">
                <span>
                  Selected: <strong className="font-mono">{selectedResultIds.length}</strong> result row(s)
                </span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={!selectedResultIds.length} onClick={() => handleResultsTransition('approve')} className="px-3 py-1.5 bg-white border border-stone-300 rounded font-medium disabled:opacity-50">
                    Approve Selected
                  </button>
                  <button type="button" disabled={!selectedResultIds.length} onClick={() => handleResultsTransition('publish')} className="px-3 py-1.5 bg-[#0F2447] text-white rounded font-medium disabled:opacity-50">
                    Publish to Student Portal
                  </button>
                  <button type="button" disabled={!selectedResultIds.length} onClick={() => handleResultsTransition('reopen')} className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-50 border border-amber-300 text-amber-900 rounded font-medium disabled:opacity-50">
                    <RotateCcw className="w-3 h-3" /> Reopen for Teacher
                  </button>
                </div>
              </div>

              {/* Results Moderation Table */}
              <div className="no-print bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="py-2.5 px-3 text-left">
                        <input
                          type="checkbox"
                          checked={resultsList.length > 0 && selectedResultIds.length === resultsList.length}
                          onChange={(e) => setSelectedResultIds(e.target.checked ? resultsList.map((r) => r.id) : [])}
                        />
                      </th>
                      <th className="py-2.5 px-3 text-left">Student</th>
                      <th className="py-2.5 px-3 text-left">Class</th>
                      <th className="py-2.5 px-3 text-left">Subject</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">CA</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Exam</th>
                      <th className="py-2.5 px-3 text-right tabular-nums">Total</th>
                      <th className="py-2.5 px-3 text-center">Grade</th>
                      <th className="py-2.5 px-3 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {resultsList.map((r) => (
                      <tr key={r.id} className="hover:bg-stone-50/70">
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={selectedResultIds.includes(r.id)}
                            onChange={(e) =>
                              setSelectedResultIds((prev) =>
                                e.target.checked ? [...prev, r.id] : prev.filter((x) => x !== r.id)
                              )
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-stone-900">{r.last_name}, {r.first_name}</span>
                          <span className="block font-mono text-[11px] text-stone-500">{r.admission_number}</span>
                        </td>
                        <td className="py-2.5 px-3">{r.class_name} {r.arm_name}</td>
                        <td className="py-2.5 px-3">{r.subject_name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.ca_score}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.exam_score}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">{r.total_score}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-[#0F2447]">{r.grade}</td>
                        <td className="py-2.5 px-3 capitalize font-medium">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Official Student Report Sheet Preview & Remarks Editor */}
              <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-5">
                <div className="no-print flex flex-wrap items-end gap-3 border-b border-stone-200 pb-4">
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-xs font-medium text-stone-700 mb-1">Generate Student Report Sheet</label>
                    <select
                      value={reportTarget.studentId}
                      onChange={(e) => setReportTarget({ ...reportTarget, studentId: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded bg-white"
                    >
                      <option value="">Select Student</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.admission_number} — {s.last_name}, {s.first_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Session</label>
                    <select
                      value={reportTarget.sessionId}
                      onChange={(e) => setReportTarget({ ...reportTarget, sessionId: e.target.value })}
                      className="px-3 py-2 text-xs border border-stone-300 rounded bg-white"
                    >
                      {structure.sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Term</label>
                    <select
                      value={reportTarget.termId}
                      onChange={(e) => setReportTarget({ ...reportTarget, termId: e.target.value })}
                      className="px-3 py-2 text-xs border border-stone-300 rounded bg-white"
                    >
                      {structure.terms
                        .filter((t) => String(t.session_id) === reportTarget.sessionId)
                        .map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadStudentReport()}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded hover:bg-[#173568]"
                  >
                    Load Report Sheet
                  </button>
                </div>

                {activeReport && (
                  <div className="space-y-6">
                    <form onSubmit={handleSaveReportRemarks} className="no-print bg-[#FBF9F5] border border-stone-200 rounded-lg p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <input
                        placeholder="Class Teacher Remark"
                        value={remarkForm.classTeacherComment}
                        onChange={(e) => setRemarkForm({ ...remarkForm, classTeacherComment: e.target.value })}
                        className="px-3 py-2 border border-stone-300 rounded bg-white"
                      />
                      <input
                        placeholder="Principal Remark"
                        value={remarkForm.principalComment}
                        onChange={(e) => setRemarkForm({ ...remarkForm, principalComment: e.target.value })}
                        className="px-3 py-2 border border-stone-300 rounded bg-white"
                      />
                      <div className="flex items-center gap-2">
                        <span>Attendance:</span>
                        <input type="number" value={remarkForm.attendancePresent} onChange={(e) => setRemarkForm({ ...remarkForm, attendancePresent: e.target.value })} className="w-16 px-2 py-1.5 border border-stone-300 rounded bg-white font-mono" />
                        <span>/</span>
                        <input type="number" value={remarkForm.attendanceTotal} onChange={(e) => setRemarkForm({ ...remarkForm, attendanceTotal: e.target.value })} className="w-16 px-2 py-1.5 border border-stone-300 rounded bg-white font-mono" />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          placeholder="Promotion Status (e.g. Promoted to SS 3)"
                          value={remarkForm.promotionStatus}
                          onChange={(e) => setRemarkForm({ ...remarkForm, promotionStatus: e.target.value })}
                          className="flex-1 px-3 py-1.5 border border-stone-300 rounded bg-white"
                        />
                        <button type="submit" className="px-4 py-1.5 bg-[#0F2447] text-white rounded font-medium">
                          Save Remarks
                        </button>
                      </div>
                    </form>

                    <ResultSheet report={activeReport} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== RESULT PINS ==================== */}
          {section === 'pins' && structure && (
            <div className="space-y-6">
              <form onSubmit={handleGeneratePins} className="bg-white border border-stone-200 rounded-lg p-6 space-y-4 text-xs">
                <h2 className="font-display text-lg font-bold text-[#0F2447]">Generate Result-Checking PINs</h2>
                <p className="text-stone-600">
                  PINs are cryptographically generated and stored strictly as salted scrypt hashes. Copy or print newly generated PINs immediately upon creation.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Issuance Mode</label>
                    <select value={pinGenForm.mode} onChange={(e) => setPinGenForm({ ...pinGenForm, mode: e.target.value as 'single' | 'arm' })} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                      <option value="single">Single Student</option>
                      <option value="arm">Entire Class Arm</option>
                    </select>
                  </div>
                  {pinGenForm.mode === 'single' ? (
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-stone-700 mb-1">Student</label>
                      <select required value={pinGenForm.studentId} onChange={(e) => setPinGenForm({ ...pinGenForm, studentId: e.target.value })} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                        <option value="">Select Student</option>
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.admission_number} — {s.last_name}, {s.first_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-stone-700 mb-1">Class Arm</label>
                      <select required value={pinGenForm.classArmId} onChange={(e) => setPinGenForm({ ...pinGenForm, classArmId: e.target.value })} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                        {structure.classArms.map((ca) => (
                          <option key={ca.id} value={ca.id}>{ca.class_name} {ca.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Session</label>
                    <select value={pinGenForm.sessionId} onChange={(e) => setPinGenForm({ ...pinGenForm, sessionId: e.target.value })} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                      {structure.sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Term</label>
                    <select value={pinGenForm.termId} onChange={(e) => setPinGenForm({ ...pinGenForm, termId: e.target.value })} className="w-full px-2.5 py-2 border border-stone-300 rounded bg-white">
                      {structure.terms
                        .filter((t) => String(t.session_id) === pinGenForm.sessionId)
                        .map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input type="number" min={1} max={50} title="Max Uses" value={pinGenForm.maxUses} onChange={(e) => setPinGenForm({ ...pinGenForm, maxUses: e.target.value })} className="w-16 px-2 py-2 border border-stone-300 rounded font-mono" />
                    <button type="submit" className="flex-1 px-4 py-2 bg-[#0F2447] text-white rounded font-medium hover:bg-[#173568]">
                      Issue PIN
                    </button>
                  </div>
                </div>
              </form>

              {newlyIssuedPins.length > 0 && (
                <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm text-[#14532D]">
                      Newly Issued PIN Slips (Shown Once — Distribute Securely)
                    </h3>
                    <button type="button" onClick={() => window.print()} className="px-3 py-1.5 text-xs bg-white border border-emerald-300 rounded font-medium">
                      Print PIN Slips
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {newlyIssuedPins.map((p, i) => (
                      <div key={i} className="bg-white border border-emerald-200 rounded p-3">
                        <p className="font-semibold text-stone-900">{p.studentName}</p>
                        <p className="font-mono text-stone-500">{p.admissionNumber}</p>
                        <p className="font-mono text-base font-bold text-[#0F2447] mt-1">{p.pin}</p>
                        <p className="text-[11px] text-stone-500 mt-0.5">Max Uses: {p.maxUses}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="py-2.5 px-4 text-left">PIN Prefix</th>
                      <th className="py-2.5 px-4 text-left">Student</th>
                      <th className="py-2.5 px-4 text-left">Session & Term</th>
                      <th className="py-2.5 px-4 text-right tabular-nums">Usage</th>
                      <th className="py-2.5 px-4 text-left">Expires</th>
                      <th className="py-2.5 px-4 text-left">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {pinsList.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#0F2447]">{p.pin_prefix}••••••</td>
                        <td className="py-2.5 px-4">
                          {p.last_name}, {p.first_name} ({p.admission_number})
                        </td>
                        <td className="py-2.5 px-4">{p.session_name} · {p.term_name}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.uses_count} / {p.max_uses}</td>
                        <td className="py-2.5 px-4 font-mono">{String(p.expires_at).slice(0, 10)}</td>
                        <td className="py-2.5 px-4">{p.is_active ? 'Active' : 'Revoked'}</td>
                        <td className="py-2.5 px-4 text-right">
                          {p.is_active === 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({
                                  title: 'Revoke Result PIN',
                                  message: `Revoke PIN ${p.pin_prefix}•••••• for ${p.admission_number}?`,
                                  onConfirm: async () => {
                                    await apiFetch(`/api/admin/pins/${p.id}/revoke`, { method: 'PATCH' });
                                    loadPins();
                                  },
                                })
                              }
                              className="text-red-700 hover:underline font-medium"
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== WEBSITE CMS & ANNOUNCEMENTS ==================== */}
          {section === 'cms' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveCms} className="bg-white border border-stone-200 rounded-lg p-6 space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-[#0F2447]" />
                    <h2 className="font-display text-lg font-bold text-[#0F2447]">School Profile & Website Content</h2>
                  </div>
                  <button type="submit" className="px-4 py-2 bg-[#0F2447] text-white rounded font-medium hover:bg-[#173568]">
                    Save & Publish Changes
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    ['school_name', 'School Name'],
                    ['school_motto', 'School Motto'],
                    ['school_address', 'Campus Address'],
                    ['school_phone', 'Phone Number'],
                    ['school_email', 'Admissions / Contact Email'],
                    ['office_hours', 'Office Hours'],
                    ['principal_name', 'Principal Name'],
                    ['campus_lat', 'Campus Latitude'],
                    ['campus_lng', 'Campus Longitude'],
                  ].map(([key, label]) => (
                    <div key={key}>
                      <label className="block font-medium text-stone-700 mb-1">{label}</label>
                      <input
                        value={cmsSettings[key] || ''}
                        onChange={(e) => setCmsSettings({ ...cmsSettings, [key]: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 rounded"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Show Class Position on Results</label>
                    <select
                      value={cmsSettings.show_class_position || 'true'}
                      onChange={(e) => setCmsSettings({ ...cmsSettings, show_class_position: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 rounded bg-white"
                    >
                      <option value="true">Enabled (Show Position)</option>
                      <option value="false">Hidden (Withheld)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Principal Photo</label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 rounded cursor-pointer bg-[#F3EFE7]">
                      <Upload className="w-3.5 h-3.5" /> Update Photo
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handlePassportUpload(e, 'principal')} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Principal&apos;s Welcome Message</label>
                    <textarea rows={4} value={cmsSettings.principal_message || ''} onChange={(e) => setCmsSettings({ ...cmsSettings, principal_message: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded" />
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">About the School Overview</label>
                    <textarea rows={4} value={cmsSettings.about_overview || ''} onChange={(e) => setCmsSettings({ ...cmsSettings, about_overview: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded" />
                  </div>
                </div>
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form onSubmit={handlePublishAnnouncement} className="lg:col-span-5 bg-white border border-stone-200 rounded-lg p-6 space-y-3 text-xs">
                  <h3 className="font-display text-lg font-bold text-[#0F2447]">Publish Announcement</h3>
                  <input required placeholder="Announcement Headline" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={annForm.category} onChange={(e) => setAnnForm({ ...annForm, category: e.target.value })} className="px-3 py-2 border border-stone-300 rounded bg-white">
                      <option value="General">General</option>
                      <option value="Academic">Academic</option>
                      <option value="Admissions">Admissions</option>
                      <option value="Achievements">Achievements</option>
                    </select>
                    <input type="date" required value={annForm.eventDate} onChange={(e) => setAnnForm({ ...annForm, eventDate: e.target.value })} className="px-3 py-2 border border-stone-300 rounded" />
                  </div>
                  <input required placeholder="Short Summary" value={annForm.summary} onChange={(e) => setAnnForm({ ...annForm, summary: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded" />
                  <textarea required rows={4} placeholder="Full announcement details..." value={annForm.content} onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded" />
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={annForm.isPinned} onChange={(e) => setAnnForm({ ...annForm, isPinned: e.target.checked })} />
                    Pin to top of announcements
                  </label>
                  <button type="submit" className="px-4 py-2 bg-[#0F2447] text-white rounded font-medium">
                    Publish Notice
                  </button>
                </form>

                <div className="lg:col-span-7 bg-white border border-stone-200 rounded-lg p-6 space-y-3 text-xs">
                  <h3 className="font-display text-lg font-bold text-[#0F2447]">Published Announcements</h3>
                  <div className="divide-y divide-stone-200">
                    {announcements.map((a) => (
                      <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <p className="font-semibold text-stone-900">{a.title}</p>
                          <p className="text-stone-500 mt-0.5">{a.category} · {a.event_date}</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                            loadCms();
                            onRefreshPublicSite();
                          }}
                          className="text-red-700 hover:underline shrink-0"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== ADMISSIONS & INQUIRIES ==================== */}
          {section === 'inquiries' && (
            <div className="space-y-6 text-xs">
              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-stone-200 font-display text-base font-bold text-[#0F2447]">
                  Admissions Applications ({admissions.length})
                </div>
                {admissions.length === 0 ? (
                  <div className="p-8 text-center text-stone-500">No online admission applications submitted yet.</div>
                ) : (
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                        <th className="py-2.5 px-4 text-left">Ref Code</th>
                        <th className="py-2.5 px-4 text-left">Candidate</th>
                        <th className="py-2.5 px-4 text-left">Class</th>
                        <th className="py-2.5 px-4 text-left">Guardian</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {admissions.map((adm) => (
                        <tr key={adm.id}>
                          <td className="py-2.5 px-4 font-mono font-semibold">{adm.reference_code}</td>
                          <td className="py-2.5 px-4">{adm.applicant_name} ({adm.gender})</td>
                          <td className="py-2.5 px-4">{adm.target_class}</td>
                          <td className="py-2.5 px-4">{adm.guardian_name} · {adm.guardian_phone}</td>
                          <td className="py-2.5 px-4">
                            <select
                              value={adm.status}
                              onChange={async (e) => {
                                await apiFetch(`/api/admin/admissions/${adm.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: e.target.value }),
                                });
                                loadInquiries();
                              }}
                              className="px-2 py-1 border border-stone-300 rounded bg-white"
                            >
                              <option value="pending">Pending</option>
                              <option value="shortlisted">Shortlisted</option>
                              <option value="admitted">Admitted</option>
                              <option value="declined">Declined</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-stone-200 font-display text-base font-bold text-[#0F2447]">
                  Contact Inquiries ({inquiries.length})
                </div>
                {inquiries.length === 0 ? (
                  <div className="p-8 text-center text-stone-500">No contact inquiries received yet.</div>
                ) : (
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                        <th className="py-2.5 px-4 text-left">Sender</th>
                        <th className="py-2.5 px-4 text-left">Subject & Message</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {inquiries.map((inq) => (
                        <tr key={inq.id}>
                          <td className="py-2.5 px-4">
                            <p className="font-medium">{inq.full_name}</p>
                            <p className="text-stone-500">{inq.email}</p>
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-medium">{inq.subject}</p>
                            <p className="text-stone-600">{inq.message}</p>
                          </td>
                          <td className="py-2.5 px-4">
                            <select
                              value={inq.status}
                              onChange={async (e) => {
                                await apiFetch(`/api/admin/inquiries/${inq.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: e.target.value }),
                                });
                                loadInquiries();
                              }}
                              className="px-2 py-1 border border-stone-300 rounded bg-white"
                            >
                              <option value="new">New</option>
                              <option value="reviewed">Reviewed</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ==================== AUDIT LOGS ==================== */}
          {section === 'audit' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-stone-600">
                  Immutable security and administrative event log (latest 150 events).
                </p>
                {user.role === 'super_admin' && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmModal({
                        title: 'Purge Sample Development Records',
                        message:
                          'Remove all sample test students, teachers, and demo PINs marked for development? Your current Super Administrator session will be preserved.',
                        onConfirm: async () => {
                          await apiFetch('/api/admin/demo-records', { method: 'DELETE' });
                          setBanner({ type: 'ok', text: 'Sample development records removed.' });
                          loadAudit();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 text-red-700 bg-white rounded hover:bg-red-50 font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Purge Sample Test Data
                  </button>
                )}
              </div>

              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="py-2.5 px-4 text-left">Timestamp</th>
                      <th className="py-2.5 px-4 text-left">Actor</th>
                      <th className="py-2.5 px-4 text-left">Action</th>
                      <th className="py-2.5 px-4 text-left">Target</th>
                      <th className="py-2.5 px-4 text-left">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 px-4 font-mono text-stone-500 whitespace-nowrap">{log.created_at}</td>
                        <td className="py-2 px-4">{log.actor_name} ({log.actor_role})</td>
                        <td className="py-2 px-4 font-mono font-semibold text-[#0F2447]">{log.action}</td>
                        <td className="py-2 px-4 text-stone-600">{log.entity_type} #{log.entity_id}</td>
                        <td className="py-2 px-4 font-mono text-stone-500">{log.ip_address}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Confirmation Dialog */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#0F2447]">{confirmModal.title}</h3>
            <p className="text-sm text-stone-600 leading-relaxed">{confirmModal.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 rounded hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmModal.onConfirm;
                  setConfirmModal(null);
                  await fn();
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded hover:bg-[#173568]"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {teacherReset && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setTeacherReset(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/admin/teachers/${teacherReset.id}/reset-password`, {
                  method: 'PATCH',
                  body: JSON.stringify({ newPassword: teacherReset.password }),
                });
                setBanner({ type: 'ok', text: `Password reset for ${teacherReset.name} (${teacherReset.staffId}).` });
                setTeacherReset(null);
              } catch (err: any) {
                setBanner({ type: 'err', text: err.message || 'Failed to reset teacher password.' });
              }
            }}
            className="bg-white border border-stone-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F2447]">
              Reset Teacher Password — {teacherReset.name}
            </h3>
            <p className="text-xs text-stone-500 font-mono">Staff ID: {teacherReset.staffId}</p>
            <input
              required
              minLength={6}
              type="password"
              placeholder="Enter new password (min 6 chars)"
              value={teacherReset.password}
              onChange={(e) => setTeacherReset({ ...teacherReset, password: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-stone-300 rounded font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTeacherReset(null)} className="px-4 py-2 text-xs font-medium border border-stone-300 rounded">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded">
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}

      <ChangePasswordModal
        open={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        onSuccess={(msg) => setBanner({ type: 'ok', text: msg })}
      />
    </div>
  );
}
