import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Printer,
  Save,
  Send,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import ChangePasswordModal from './ChangePasswordModal.tsx';
import type { AuthUser, GradingScaleRow } from '../types.ts';

interface TeacherDashboardProps {
  user: AuthUser;
  schoolName: string;
  onLogout: () => void;
}

interface AssignmentRow {
  id: number;
  subject_id: number;
  subject_code: string;
  subject_name: string;
  class_arm_id: number;
  class_name: string;
  arm_name: string;
  session_id: number;
  session_name: string;
  is_class_teacher: number;
}

interface RosterStudent {
  student_id: number;
  admission_number: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  result_id: number | null;
  ca_score: number | null;
  exam_score: number | null;
  total_score: number | null;
  grade: string | null;
  remark: string | null;
  status: string;
}

export default function TeacherDashboard({ user, schoolName, onLogout }: TeacherDashboardProps) {
  const [tab, setTab] = useState<'scores' | 'remarks'>('scores');
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [sessions, setSessions] = useState<Array<{ id: number; name: string; is_current: number }>>([]);
  const [terms, setTerms] = useState<Array<{ id: number; session_id: number; name: string; is_current: number }>>([]);
  const [limits, setLimits] = useState({ maxCa: 40, maxExam: 60 });
  const [scales, setScales] = useState<GradingScaleRow[]>([]);

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<number>(0);
  const [selectedTermId, setSelectedTermId] = useState<number>(0);
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [draftScores, setDraftScores] = useState<Record<number, { ca: string; exam: string }>>({});
  const [loading, setLoading] = useState(true);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [csvFeedback, setCsvFeedback] = useState<{ imported: number; errors: string[] } | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // Class Teacher remarks state
  const [ctStudents, setCtStudents] = useState<
    Array<{
      student_id: number;
      admission_number: string;
      first_name: string;
      last_name: string;
      class_teacher_comment: string | null;
      attendance_present: number;
      attendance_total: number;
    }>
  >([]);
  const [ctEdits, setCtEdits] = useState<Record<number, { comment: string; present: string; total: string }>>({});

  useEffect(() => {
    loadWorkspace();
  }, []);

  async function loadWorkspace() {
    setLoading(true);
    try {
      const data = await apiFetch<{
        assignments: AssignmentRow[];
        sessions: Array<{ id: number; name: string; is_current: number }>;
        terms: Array<{ id: number; session_id: number; name: string; is_current: number }>;
        limits: { maxCa: number; maxExam: number };
        gradingScales: GradingScaleRow[];
      }>('/api/teacher/workspace');
      setAssignments(data.assignments);
      setSessions(data.sessions);
      setTerms(data.terms);
      setLimits(data.limits);
      setScales(data.gradingScales);

      const currAssign = data.assignments[0];
      if (currAssign) {
        setSelectedAssignmentId(currAssign.id);
        const matchingTerms = data.terms.filter((t) => t.session_id === currAssign.session_id);
        const currTerm = matchingTerms.find((t) => t.is_current === 1) || matchingTerms[0];
        if (currTerm) setSelectedTermId(currTerm.id);
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Failed to load workspace.' });
    } finally {
      setLoading(false);
    }
  }

  const activeAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId) || null,
    [assignments, selectedAssignmentId]
  );

  const availableTerms = useMemo(
    () => (activeAssignment ? terms.filter((t) => t.session_id === activeAssignment.session_id) : []),
    [terms, activeAssignment]
  );

  const classTeacherAssignments = useMemo(
    () => assignments.filter((a) => a.is_class_teacher === 1),
    [assignments]
  );

  useEffect(() => {
    if (activeAssignment && selectedTermId) {
      if (tab === 'scores') {
        loadRoster(activeAssignment, selectedTermId);
      } else if (activeAssignment.is_class_teacher === 1) {
        loadClassTeacherStudents(activeAssignment, selectedTermId);
      }
    }
  }, [activeAssignment?.id, selectedTermId, tab]);

  async function loadRoster(assign: AssignmentRow, termId: number) {
    setRosterLoading(true);
    setCsvFeedback(null);
    try {
      const data = await apiFetch<{ students: RosterStudent[]; limits: { maxCa: number; maxExam: number } }>(
        `/api/teacher/roster?subjectId=${assign.subject_id}&classArmId=${assign.class_arm_id}&sessionId=${assign.session_id}&termId=${termId}`
      );
      setRoster(data.students);
      setLimits(data.limits);
      const map: Record<number, { ca: string; exam: string }> = {};
      for (const s of data.students) {
        map[s.student_id] = {
          ca: s.ca_score !== null ? String(s.ca_score) : '',
          exam: s.exam_score !== null ? String(s.exam_score) : '',
        };
      }
      setDraftScores(map);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Failed to load class roster.' });
    } finally {
      setRosterLoading(false);
    }
  }

  async function loadClassTeacherStudents(assign: AssignmentRow, termId: number) {
    try {
      const data = await apiFetch<{ students: typeof ctStudents }>(
        `/api/teacher/class-teacher-students?classArmId=${assign.class_arm_id}&sessionId=${assign.session_id}&termId=${termId}`
      );
      setCtStudents(data.students);
      const map: Record<number, { comment: string; present: string; total: string }> = {};
      for (const s of data.students) {
        map[s.student_id] = {
          comment: s.class_teacher_comment || '',
          present: String(s.attendance_present ?? 0),
          total: String(s.attendance_total ?? 60),
        };
      }
      setCtEdits(map);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Failed to load class teacher students.' });
    }
  }

  function previewGrade(total: number): { grade: string; remark: string } {
    for (const sc of scales) {
      if (total >= sc.min_score && total <= sc.max_score) {
        return { grade: sc.grade, remark: sc.remark };
      }
    }
    return { grade: '—', remark: '—' };
  }

  async function handleSaveDrafts() {
    if (!activeAssignment || !selectedTermId) return;
    setFeedback(null);

    const entries: Array<{ studentId: number; caScore: number; examScore: number }> = [];
    for (const s of roster) {
      if (s.status === 'approved' || s.status === 'published') continue;
      const d = draftScores[s.student_id];
      if (!d || (d.ca === '' && d.exam === '')) continue;
      const ca = Number(d.ca || 0);
      const exam = Number(d.exam || 0);
      if (Number.isNaN(ca) || Number.isNaN(exam) || ca < 0 || ca > limits.maxCa || exam < 0 || exam > limits.maxExam) {
        setFeedback({
          type: 'err',
          text: `Invalid scores for ${s.last_name} ${s.first_name}. CA must be 0–${limits.maxCa} and Exam 0–${limits.maxExam}.`,
        });
        return;
      }
      entries.push({ studentId: s.student_id, caScore: ca, examScore: exam });
    }

    if (entries.length === 0) {
      setFeedback({ type: 'err', text: 'Enter at least one editable student score before saving.' });
      return;
    }

    try {
      const res = await apiFetch<{ savedCount: number; skippedLocked: number[] }>('/api/teacher/results/save', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: activeAssignment.subject_id,
          classArmId: activeAssignment.class_arm_id,
          sessionId: activeAssignment.session_id,
          termId: selectedTermId,
          entries,
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Saved ${res.savedCount} student score(s) as draft.${res.skippedLocked.length ? ` (${res.skippedLocked.length} locked row(s) skipped)` : ''}`,
      });
      loadRoster(activeAssignment, selectedTermId);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Save failed.' });
    }
  }

  async function handleSubmitForApproval() {
    if (!activeAssignment || !selectedTermId) return;
    setFeedback(null);
    try {
      const res = await apiFetch<{ submittedCount: number }>('/api/teacher/results/submit', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: activeAssignment.subject_id,
          classArmId: activeAssignment.class_arm_id,
          sessionId: activeAssignment.session_id,
          termId: selectedTermId,
        }),
      });
      setFeedback({
        type: 'ok',
        text:
          res.submittedCount > 0
            ? `Submitted ${res.submittedCount} draft result(s) for Administrator approval.`
            : 'No draft results were pending submission. Save draft scores first.',
      });
      loadRoster(activeAssignment, selectedTermId);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Submission failed.' });
    }
  }

  function handleDownloadCsvTemplate() {
    if (!activeAssignment) return;
    const header = 'admission_number,student_name,ca_score,exam_score';
    const lines = roster.map(
      (s) =>
        `"${s.admission_number}","${s.last_name} ${s.first_name}",${s.ca_score ?? ''},${s.exam_score ?? ''}`
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeAssignment.class_name}_${activeAssignment.arm_name}_${activeAssignment.subject_code}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeAssignment || !selectedTermId) return;
    const text = await file.text();
    setFeedback(null);
    setCsvFeedback(null);
    try {
      const res = await apiFetch<{ importedCount: number; rowErrors: string[] }>('/api/teacher/results/bulk-csv', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: activeAssignment.subject_id,
          classArmId: activeAssignment.class_arm_id,
          sessionId: activeAssignment.session_id,
          termId: selectedTermId,
          csvContent: text,
        }),
      });
      setCsvFeedback({ imported: res.importedCount, errors: res.rowErrors });
      setFeedback({ type: 'ok', text: `Bulk CSV processed: ${res.importedCount} score(s) imported as draft.` });
      loadRoster(activeAssignment, selectedTermId);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'CSV upload failed.' });
    }
  }

  async function handleSaveClassTeacherRemark(studentId: number) {
    if (!activeAssignment || !selectedTermId) return;
    const edit = ctEdits[studentId];
    if (!edit) return;
    try {
      await apiFetch('/api/teacher/class-teacher-remark', {
        method: 'PUT',
        body: JSON.stringify({
          studentId,
          classArmId: activeAssignment.class_arm_id,
          sessionId: activeAssignment.session_id,
          termId: selectedTermId,
          comment: edit.comment,
          attendancePresent: Number(edit.present || 0),
          attendanceTotal: Number(edit.total || 60),
        }),
      });
      setFeedback({ type: 'ok', text: 'Class teacher remark and attendance saved.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Failed to save remark.' });
    }
  }

  return (
    <div className="min-h-screen bg-[#FBF9F5] flex flex-col">
      <header className="no-print bg-white border-b border-stone-200 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#8C6229] font-medium">{schoolName} · Teacher Workspace</p>
          <h1 className="font-display text-xl font-bold text-[#0F2447]">{user.fullName}</h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F3EFE7] rounded-lg border border-stone-200">
            <button
              type="button"
              onClick={() => setTab('scores')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === 'scores' ? 'bg-white text-[#0F2447] shadow-xs' : 'text-stone-600'
              }`}
            >
              Subject Score Entry
            </button>
            {classTeacherAssignments.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTab('remarks');
                  if (!activeAssignment || activeAssignment.is_class_teacher !== 1) {
                    setSelectedAssignmentId(classTeacherAssignments[0].id);
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  tab === 'remarks' ? 'bg-white text-[#0F2447] shadow-xs' : 'text-stone-600'
                }`}
              >
                Class Teacher Remarks
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2447] border border-stone-300 rounded-md hover:bg-stone-50"
          >
            <KeyRound className="w-3.5 h-3.5" /> Password
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-md hover:bg-stone-50"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {/* Assignment & Term Filter Bar */}
        <section className="no-print bg-white border border-stone-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Assigned Class & Subject ({assignments.length} assigned)
            </label>
            <select
              value={selectedAssignmentId}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                setSelectedAssignmentId(nextId);
                const nextAssign = assignments.find((a) => a.id === nextId);
                if (nextAssign) {
                  const tList = terms.filter((t) => t.session_id === nextAssign.session_id);
                  const cur = tList.find((t) => t.is_current === 1) || tList[0];
                  if (cur) setSelectedTermId(cur.id);
                }
              }}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
            >
              {assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.class_name} {a.arm_name} — {a.subject_name} ({a.session_name})
                  {a.is_class_teacher ? ' [Class Teacher]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-stone-700 mb-1">Academic Term</label>
            <select
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
            >
              {availableTerms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.is_current ? '(Current)' : ''}
                </option>
              ))}
            </select>
          </div>

          {tab === 'scores' && (
            <div className="md:col-span-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-md hover:bg-stone-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV Template
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2447] bg-[#F3EFE7] border border-stone-300 rounded-md hover:bg-stone-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Bulk CSV Upload
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFileChange} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-md hover:bg-stone-50"
              >
                <Printer className="w-3.5 h-3.5" /> Print Sheet
              </button>
            </div>
          )}
        </section>

        {feedback && (
          <div
            className={`no-print p-3.5 rounded-md border text-xs flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-[#14532D]'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {csvFeedback && csvFeedback.errors.length > 0 && (
          <div className="no-print p-4 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 space-y-1">
            <p className="font-semibold">CSV Row Warnings ({csvFeedback.errors.length}):</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {csvFeedback.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-stone-200 rounded-lg p-12 text-center text-sm text-stone-500">
            Loading assigned classes...
          </div>
        ) : assignments.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-lg p-12 text-center text-sm text-stone-600">
            You do not have any class or subject assignments yet. Contact the School Administrator.
          </div>
        ) : tab === 'scores' ? (
          <section className="print-only-sheet bg-white border border-stone-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4 bg-[#F3EFE7]/60">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F2447]">
                  {activeAssignment?.class_name} {activeAssignment?.arm_name} — {activeAssignment?.subject_name}
                </h2>
                <p className="text-xs text-stone-600">
                  Max Marks: CA ({limits.maxCa}) + Exam ({limits.maxExam}) = 100 · Approved/Published scores are locked
                </p>
              </div>
              <div className="no-print flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveDrafts}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0F2447] bg-white border border-stone-300 rounded-md hover:bg-stone-50"
                >
                  <Save className="w-3.5 h-3.5" /> Save Drafts
                </button>
                <button
                  type="button"
                  onClick={handleSubmitForApproval}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568]"
                >
                  <Send className="w-3.5 h-3.5" /> Submit for Approval
                </button>
              </div>
            </div>

            {rosterLoading ? (
              <div className="p-10 text-center text-sm text-stone-500">Loading class roster...</div>
            ) : roster.length === 0 ? (
              <div className="p-10 text-center text-sm text-stone-500">
                No students enrolled in {activeAssignment?.class_name} {activeAssignment?.arm_name} for this term.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                      <th className="text-left py-3 px-4 font-semibold">Admission No</th>
                      <th className="text-left py-3 px-4 font-semibold">Student Name</th>
                      <th className="text-right py-3 px-4 font-semibold tabular-nums">CA ({limits.maxCa})</th>
                      <th className="text-right py-3 px-4 font-semibold tabular-nums">Exam ({limits.maxExam})</th>
                      <th className="text-right py-3 px-4 font-semibold tabular-nums">Total</th>
                      <th className="text-center py-3 px-4 font-semibold">Grade</th>
                      <th className="text-left py-3 px-4 font-semibold">Remark</th>
                      <th className="text-left py-3 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {roster.map((s) => {
                      const locked = s.status === 'approved' || s.status === 'published';
                      const draft = draftScores[s.student_id] || { ca: '', exam: '' };
                      const hasInput = draft.ca !== '' || draft.exam !== '';
                      const total = hasInput ? Number(draft.ca || 0) + Number(draft.exam || 0) : null;
                      const g = total !== null ? previewGrade(total) : { grade: '—', remark: '—' };

                      return (
                        <tr key={s.student_id} className="hover:bg-stone-50/70">
                          <td className="py-2.5 px-4 font-mono text-stone-700 tabular-nums">{s.admission_number}</td>
                          <td className="py-2.5 px-4 font-medium text-stone-900">
                            {s.last_name}, {s.first_name}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              max={limits.maxCa}
                              step="0.5"
                              disabled={locked}
                              value={draft.ca}
                              onChange={(e) =>
                                setDraftScores({
                                  ...draftScores,
                                  [s.student_id]: { ...draft, ca: e.target.value },
                                })
                              }
                              className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-stone-300 rounded disabled:bg-stone-100 disabled:text-stone-500"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              max={limits.maxExam}
                              step="0.5"
                              disabled={locked}
                              value={draft.exam}
                              onChange={(e) =>
                                setDraftScores({
                                  ...draftScores,
                                  [s.student_id]: { ...draft, exam: e.target.value },
                                })
                              }
                              className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-stone-300 rounded disabled:bg-stone-100 disabled:text-stone-500"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-stone-900">
                            {total !== null ? Math.round(total * 100) / 100 : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-center font-mono font-bold text-[#0F2447]">{g.grade}</td>
                          <td className="py-2.5 px-4 text-stone-600">{g.remark}</td>
                          <td className="py-2.5 px-4">
                            <span className="inline-flex items-center gap-1 font-medium capitalize text-stone-700">
                              {locked && <Lock className="w-3 h-3 text-[#8C6229]" />}
                              {s.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 bg-[#F3EFE7]/60 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F2447]">
                  Class Teacher Remarks & Attendance — {activeAssignment?.class_name} {activeAssignment?.arm_name}
                </h2>
                <p className="text-xs text-stone-600">Record terminal attendance and pastoral comments</p>
              </div>
              <FileSpreadsheet className="w-5 h-5 text-[#0F2447]" />
            </div>

            <div className="divide-y divide-stone-200">
              {ctStudents.map((s) => {
                const edit = ctEdits[s.student_id] || { comment: '', present: '0', total: '60' };
                return (
                  <div key={s.student_id} className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-3">
                      <p className="font-semibold text-sm text-stone-900">
                        {s.last_name}, {s.first_name}
                      </p>
                      <p className="text-xs font-mono text-stone-500">{s.admission_number}</p>
                    </div>
                    <div className="lg:col-span-2 flex items-center gap-2 text-xs">
                      <input
                        type="number"
                        min={0}
                        value={edit.present}
                        onChange={(e) =>
                          setCtEdits({ ...ctEdits, [s.student_id]: { ...edit, present: e.target.value } })
                        }
                        className="w-16 px-2 py-1.5 border border-stone-300 rounded font-mono tabular-nums"
                      />
                      <span className="text-stone-500">/</span>
                      <input
                        type="number"
                        min={1}
                        value={edit.total}
                        onChange={(e) =>
                          setCtEdits({ ...ctEdits, [s.student_id]: { ...edit, total: e.target.value } })
                        }
                        className="w-16 px-2 py-1.5 border border-stone-300 rounded font-mono tabular-nums"
                      />
                    </div>
                    <div className="lg:col-span-5">
                      <input
                        placeholder="Enter class teacher terminal remark..."
                        value={edit.comment}
                        onChange={(e) =>
                          setCtEdits({ ...ctEdits, [s.student_id]: { ...edit, comment: e.target.value } })
                        }
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded"
                      />
                    </div>
                    <div className="lg:col-span-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleSaveClassTeacherRemark(s.student_id)}
                        className="px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded hover:bg-[#173568]"
                      >
                        Save Remark
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <ChangePasswordModal
        open={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        onSuccess={(msg) => setFeedback({ type: 'ok', text: msg })}
      />
    </div>
  );
}
