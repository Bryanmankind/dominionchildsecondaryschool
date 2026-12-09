import { useEffect, useState } from 'react';
import AdminDashboard from './components/AdminDashboard.tsx';
import AuthPortal from './components/AuthPortal.tsx';
import PublicWebsite, { type PublicPageId } from './components/PublicWebsite.tsx';
import StudentPortal from './components/StudentPortal.tsx';
import TeacherDashboard from './components/TeacherDashboard.tsx';
import { apiFetch, setAuthToken } from './lib/api.ts';
import type { AuthUser, PublicSiteData } from './types.ts';

export default function App() {
  const [siteData, setSiteData] = useState<PublicSiteData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [publicPage, setPublicPage] = useState<PublicPageId>('home');
  const [viewMode, setViewMode] = useState<'public' | 'auth' | 'dashboard'>('public');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  async function refreshSiteData() {
    try {
      const data = await apiFetch<PublicSiteData>('/api/public/site-data');
      setSiteData(data);
      setLoadError('');
    } catch (err: any) {
      setLoadError(err.message || 'Unable to load school website data.');
    }
  }

  useEffect(() => {
    refreshSiteData();
  }, []);

  function handleLogout() {
    setAuthToken(null);
    setAuthUser(null);
    setViewMode('public');
  }

  const schoolName = siteData?.settings?.school_name || 'Dominion Child Secondary School';
  const crestUrl = siteData?.settings?.crest_image_url || '/src/assets/images/school_crest_1796764923129.jpg';

  return (
    <>
      {mapsQuotaExceeded && (
        <div className="no-print bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {loadError ? (
        <div className="min-h-screen flex items-center justify-center bg-[#FBF9F5] p-6">
          <div className="bg-white border border-stone-200 rounded-lg p-6 max-w-md text-center space-y-3">
            <h1 className="font-display text-xl font-bold text-[#0F2447]">Service Temporarily Unavailable</h1>
            <p className="text-sm text-stone-600">{loadError}</p>
            <button
              type="button"
              onClick={refreshSiteData}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded-md"
            >
              Retry
            </button>
          </div>
        </div>
      ) : !siteData ? (
        <div className="min-h-screen flex items-center justify-center bg-[#FBF9F5]">
          <div className="text-center space-y-2">
            <p className="font-display text-2xl font-bold text-[#0F2447]">Dominion Child Secondary School</p>
            <p className="text-xs text-stone-500">Loading academic portal...</p>
          </div>
        </div>
      ) : viewMode === 'dashboard' && authUser ? (
        authUser.role === 'super_admin' || authUser.role === 'school_admin' ? (
          <AdminDashboard
            user={authUser}
            schoolName={schoolName}
            onRefreshPublicSite={refreshSiteData}
            onLogout={handleLogout}
          />
        ) : authUser.role === 'teacher' ? (
          <TeacherDashboard user={authUser} schoolName={schoolName} onLogout={handleLogout} />
        ) : (
          <StudentPortal user={authUser} schoolName={schoolName} onLogout={handleLogout} />
        )
      ) : viewMode === 'auth' ? (
        <AuthPortal
          schoolName={schoolName}
          crestUrl={crestUrl}
          onAuthenticated={(user) => {
            setAuthUser(user);
            setViewMode('dashboard');
          }}
          onBackToSite={() => setViewMode('public')}
        />
      ) : (
        <PublicWebsite
          siteData={siteData}
          activePage={publicPage}
          onNavigate={setPublicPage}
          onOpenPortal={() => setViewMode(authUser ? 'dashboard' : 'auth')}
        />
      )}
    </>
  );
}
