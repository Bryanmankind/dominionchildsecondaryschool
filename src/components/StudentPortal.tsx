import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { KeyRound, LogOut, ShieldCheck, User } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import ChangePasswordModal from './ChangePasswordModal.tsx';
import ResultSheet from './ResultSheet.tsx';
import type { AuthUser, ReportSheetData } from '../types.ts';

interface StudentPortalProps {
  user: AuthUser;
  schoolName: string;
  onLogout: () => void;
}

interface StudentProfileResponse {
  student: {
    id: number;
    admission_number: string;
    first_name: string;
    last_name: string;
    middle_name: string;
    gender: string;
    date_of_birth: string;
    passport_url: string;
    guardian_name: string;
    guardian_phone: string;
    address: string;
  };
  enrollments: Array<{
    session_id: number;
    term_id: number;
    session_name: string;
    term_name: string;
    class_name: string;
    arm_name: string;
  }>;
  sessions: Array<{ id: number; name: string; is_current: number }>;
  terms: Array<{ id: number; session_id: number; name: string; is_current: number }>;
}

export default function StudentPortal({ user, schoolName, onLogout }: StudentPortalProps) {
  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [pin, setPin] = useState('');
  const [sessionId, setSessionId] = useState<number>(0);
  const [termId, setTermId] = useState<number>(0);

  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<ReportSheetData | null>(null);
  const [pinStatus, setPinStatus] = useState<{ usesCount: number; maxUses: number; expiresAt: string } | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  useEffect(() => {
    apiFetch<StudentProfileResponse>('/api/student/profile')
      .then((data) => {
        setProfile(data);
        setAdmissionNumber(data.student.admission_number);
        const curSess = data.sessions.find((s) => s.is_current === 1) || data.sessions[0];
        if (curSess) {
          setSessionId(curSess.id);
          const sTerms = data.terms.filter((t) => t.session_id === curSess.id);
          const curTerm = sTerms.find((t) => t.is_current === 1) || sTerms[0];
          if (curTerm) setTermId(curTerm.id);
        }
      })
      .catch((err) => setError(err.message || 'Failed to load student profile.'));
  }, []);

  const filteredTerms = useMemo(
    () => (profile ? profile.terms.filter((t) => t.session_id === sessionId) : []),
    [profile, sessionId]
  );

  async function handleVerifyResult(e: FormEvent) {
    e.preventDefault();
    setError('');
    setChecking(true);
    try {
      const res = await apiFetch<{
        report: ReportSheetData;
        pinStatus: { usesCount: number; maxUses: number; expiresAt: string };
      }>('/api/student/check-result', {
        method: 'POST',
        body: JSON.stringify({
          admissionNumber,
          pin,
          sessionId,
          termId,
        }),
      });
      setReport(res.report);
      setPinStatus(res.pinStatus);
    } catch (err: any) {
      setError(err.message || 'Unable to verify result PIN.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FBF9F5] flex flex-col">
      <header className="no-print bg-white border-b border-stone-200 px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#8C6229] font-medium">{schoolName} · Student Portal</p>
          <h1 className="font-display text-xl font-bold text-[#0F2447]">{user.fullName}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2447] border border-stone-300 rounded-md hover:bg-stone-50"
          >
            <KeyRound className="w-3.5 h-3.5" /> Change Password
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {profile && (
          <section className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Student Identity Card */}
            <div className="lg:col-span-5 bg-white border border-stone-200 rounded-lg p-6 flex gap-4 items-start">
              {profile.student.passport_url ? (
                <img
                  src={profile.student.passport_url}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-24 object-cover rounded border border-stone-200 shrink-0"
                />
              ) : (
                <div className="w-20 h-24 rounded border border-stone-200 bg-[#F3EFE7] flex items-center justify-center shrink-0">
                  <User className="w-8 h-8 text-[#0F2447]" />
                </div>
              )}
              <div className="space-y-1 text-xs">
                <p className="font-mono font-bold text-sm text-[#0F2447]">{profile.student.admission_number}</p>
                <p className="font-semibold text-base text-stone-900">
                  {profile.student.last_name}, {profile.student.first_name} {profile.student.middle_name}
                </p>
                <p className="text-stone-600">
                  Current Class:{' '}
                  <strong className="text-stone-900">
                    {profile.enrollments[0]
                      ? `${profile.enrollments[0].class_name} ${profile.enrollments[0].arm_name}`
                      : 'Pending Enrollment'}
                  </strong>
                </p>
                <p className="text-stone-500">Guardian: {profile.student.guardian_name}</p>
              </div>
            </div>

            {/* Result Checker PIN Verification Card */}
            <div className="lg:col-span-7 bg-white border border-stone-200 rounded-lg p-6">
              <div className="flex items-center gap-2 text-[#0F2447] mb-1">
                <KeyRound className="w-4 h-4" />
                <h2 className="font-display text-lg font-bold">Check Terminal Examination Result</h2>
              </div>
              <p className="text-xs text-stone-500 mb-4">
                Enter your Admission Number and the official School-Fees Result PIN issued by the Bursary.
              </p>

              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
                  {error}
                </div>
              )}

              <form onSubmit={handleVerifyResult} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Admission Number</label>
                  <input
                    required
                    value={admissionNumber}
                    onChange={(e) => setAdmissionNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Result-Checking PIN</label>
                  <input
                    required
                    placeholder="e.g. DOM25001A9"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Academic Session</label>
                  <select
                    value={sessionId}
                    onChange={(e) => {
                      const sid = Number(e.target.value);
                      setSessionId(sid);
                      const firstT = profile.terms.find((t) => t.session_id === sid);
                      if (firstT) setTermId(firstT.id);
                    }}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  >
                    {profile.sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Term</label>
                  <select
                    value={termId}
                    onChange={(e) => setTermId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  >
                    {filteredTerms.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-1">
                  <span className="text-[11px] text-stone-500 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" />
                    Strictly protected: only your own published results can be accessed.
                  </span>
                  <button
                    type="submit"
                    disabled={checking}
                    className="px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    {checking ? 'Verifying PIN...' : 'Check Result'}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {report && <ResultSheet report={report} pinStatus={pinStatus} />}
      </main>

      <ChangePasswordModal
        open={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
}
