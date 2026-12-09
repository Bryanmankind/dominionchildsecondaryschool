import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { AuthUser } from '../types.ts';

interface AuthPortalProps {
  schoolName: string;
  crestUrl: string;
  onAuthenticated: (user: AuthUser) => void;
  onBackToSite: () => void;
}

interface AuthStatusResponse {
  hasAdmin: boolean;
  isDevDemoEnabled: boolean;
  demoAccounts: Array<{
    role: string;
    label: string;
    identifier: string;
    password: string;
    note: string;
  }>;
}

export default function AuthPortal({
  schoolName,
  crestUrl,
  onAuthenticated,
  onBackToSite,
}: AuthPortalProps) {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // First-run admin setup form (shown only when no admin exists yet)
  const [setupForm, setSetupForm] = useState({
    fullName: '',
    email: '',
    username: 'superadmin',
    password: '',
  });

  useEffect(() => {
    apiFetch<AuthStatusResponse>('/api/auth/status')
      .then(setStatus)
      .catch(() => setStatus({ hasAdmin: true, isDevDemoEnabled: false, demoAccounts: [] }));
  }, []);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleInitialAdminSetup(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify(setupForm),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || 'Failed to initialize administrator account.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FBF9F5] flex flex-col">
      <header className="border-b border-stone-200 bg-white px-6 py-4 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#0F2447] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {schoolName}
        </button>
        <div className="text-xs text-stone-500 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-[#14532D]" />
          <span>Protected Academic Portal</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sign-In Card */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-lg p-6 sm:p-8 shadow-xs">
            <div className="flex items-center gap-3 mb-6">
              <img
                src={crestUrl || '/src/assets/images/school_crest_1796764923129.jpg'}
                alt={schoolName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain rounded border border-stone-200 p-0.5"
              />
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2447]">
                  {status && !status.hasAdmin ? 'Initial Administrator Setup' : 'Portal Sign In'}
                </h1>
                <p className="text-xs text-stone-500">
                  Students, Teachers & School Administrators
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
                {error}
              </div>
            )}

            {status && !status.hasAdmin ? (
              <form onSubmit={handleInitialAdminSetup} className="space-y-4">
                <p className="text-xs text-stone-600 bg-[#F3EFE7] p-3 rounded border border-stone-200">
                  No administrator account is configured yet. Claim the primary Super Administrator account below to unlock the school portal.
                </p>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Full Name *</label>
                  <input
                    required
                    value={setupForm.fullName}
                    onChange={(e) => setSetupForm({ ...setupForm, fullName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Email *</label>
                    <input
                      required
                      type="email"
                      value={setupForm.email}
                      onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Username *</label>
                    <input
                      required
                      value={setupForm.username}
                      onChange={(e) => setSetupForm({ ...setupForm, username: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Password (min 8 chars) *</label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={setupForm.password}
                    onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 text-sm font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Creating Administrator...' : 'Claim Super Administrator Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Admission Number / Staff ID / Email
                  </label>
                  <input
                    required
                    placeholder="e.g. DCSS/2025/001 or staff email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Password</label>
                  <input
                    required
                    type="password"
                    placeholder="Enter your portal password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 text-sm font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Verifying Credentials...' : 'Sign In to Portal'}
                </button>
              </form>
            )}
          </div>

          {/* Portal Guidance & Dev Sample Accounts (Only in Development Mode) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-stone-200 rounded-lg p-5 space-y-3 text-xs text-stone-700">
              <div className="flex items-center gap-2 font-semibold text-[#0F2447] text-sm">
                <ShieldCheck className="w-4 h-4" />
                <span>Role-Separated Access</span>
              </div>
              <p className="leading-relaxed">
                <strong>Students:</strong> Sign in with your Admission Number and password, then verify your termly Result PIN to view and download your official transcript.
              </p>
              <p className="leading-relaxed">
                <strong>Teachers:</strong> Sign in with your Staff ID or school email to enter scores for your assigned classes and subjects.
              </p>
              <p className="leading-relaxed">
                <strong>Administrators:</strong> Manage students, staff, grading rules, PINs, result approvals, and website content.
              </p>
            </div>

            {status?.isDevDemoEnabled && status.demoAccounts.length > 0 && (
              <div className="bg-[#F3EFE7] border border-stone-300 rounded-lg p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#8C6229]">
                  <KeyRound className="w-4 h-4" />
                  <span>Development Sample Test Accounts</span>
                </div>
                <p className="text-[11px] text-stone-600">
                  These sample accounts are provided for development verification only and can be purged by the Super Administrator.
                </p>
                <div className="space-y-2">
                  {status.demoAccounts.map((acc) => (
                    <button
                      key={acc.role}
                      type="button"
                      onClick={() => {
                        setIdentifier(acc.identifier);
                        setPassword(acc.password);
                        setError('');
                      }}
                      className="w-full text-left bg-white border border-stone-200 hover:border-[#0F2447] rounded-md p-3 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F2447]">{acc.label}</span>
                        <span className="text-[11px] font-medium text-[#8C6229] inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" /> Fill Login
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-stone-700 mt-1">
                        {acc.identifier} · {acc.password}
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">{acc.note}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
