import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Mail,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import CampusMap from './CampusMap.tsx';
import { apiFetch } from '../lib/api.ts';
import type { AnnouncementItem, PublicSiteData } from '../types.ts';

export type PublicPageId =
  | 'home'
  | 'about'
  | 'history'
  | 'vision'
  | 'management'
  | 'academics'
  | 'departments'
  | 'admissions'
  | 'news'
  | 'gallery'
  | 'contact';

interface PublicWebsiteProps {
  siteData: PublicSiteData;
  activePage: PublicPageId;
  onNavigate: (page: PublicPageId) => void;
  onOpenPortal: () => void;
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function PublicWebsite({
  siteData,
  activePage,
  onNavigate,
  onOpenPortal,
}: PublicWebsiteProps) {
  const s = siteData.settings;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newsCategory, setNewsCategory] = useState('All');
  const [galleryCategory, setGalleryCategory] = useState('All');
  const [lightboxItem, setLightboxItem] = useState<{ title: string; imageUrl: string; caption: string } | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<AnnouncementItem | null>(null);

  // Contact form state
  const [contactForm, setContactForm] = useState({ fullName: '', email: '', phone: '', subject: '', message: '' });
  const [contactState, setContactState] = useState<{ loading: boolean; error: string; success: string }>({
    loading: false,
    error: '',
    success: '',
  });

  // Admissions form state
  const [admForm, setAdmForm] = useState({
    applicantName: '',
    dateOfBirth: '',
    gender: 'Female',
    targetClass: 'JSS 1',
    previousSchool: '',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
    notes: '',
  });
  const [admState, setAdmState] = useState<{ loading: boolean; error: string; referenceCode: string }>({
    loading: false,
    error: '',
    referenceCode: '',
  });

  const historyItems = safeParseJson<Array<{ year: string; title: string; description: string }>>(
    s.history_narrative,
    []
  );
  const coreValues = safeParseJson<Array<{ title: string; detail: string }>>(s.core_values, []);
  const managementTeam = safeParseJson<
    Array<{ name: string; role: string; qualifications: string; bio: string }>
  >(s.management_team, []);
  const departments = safeParseJson<
    Array<{ name: string; head: string; subjects: string; summary: string }>
  >(s.departments_json, []);
  const admissionReqs = safeParseJson<string[]>(s.admission_requirements, []);
  const calendarItems = safeParseJson<Array<{ date: string; event: string; category: string }>>(
    s.school_calendar,
    []
  );
  const galleryItems = safeParseJson<
    Array<{ title: string; category: string; imageUrl: string; caption: string }>
  >(s.gallery_items, []);

  const navGo = (page: PublicPageId) => {
    setMobileMenuOpen(false);
    setSelectedArticle(null);
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  async function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    setContactState({ loading: true, error: '', success: '' });
    try {
      const res = await apiFetch<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactState({ loading: false, error: '', success: res.message });
      setContactForm({ fullName: '', email: '', phone: '', subject: '', message: '' });
    } catch (err: any) {
      setContactState({ loading: false, error: err.message || 'Unable to send inquiry.', success: '' });
    }
  }

  async function handleAdmissionSubmit(e: FormEvent) {
    e.preventDefault();
    setAdmState({ loading: true, error: '', referenceCode: '' });
    try {
      const res = await apiFetch<{ referenceCode: string }>('/api/public/admissions', {
        method: 'POST',
        body: JSON.stringify(admForm),
      });
      setAdmState({ loading: false, error: '', referenceCode: res.referenceCode });
      setAdmForm({
        applicantName: '',
        dateOfBirth: '',
        gender: 'Female',
        targetClass: 'JSS 1',
        previousSchool: '',
        guardianName: '',
        guardianPhone: '',
        guardianEmail: '',
        notes: '',
      });
    } catch (err: any) {
      setAdmState({ loading: false, error: err.message || 'Submission failed.', referenceCode: '' });
    }
  }

  const isAboutGroup = ['about', 'history', 'vision', 'management'].includes(activePage);
  const isAcademicsGroup = ['academics', 'departments'].includes(activePage);
  const isNewsGroup = ['news', 'gallery'].includes(activePage);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navGo('home')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0F2447] whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-[#0F2447]"
          >
            {s.school_short_name || 'Dominion Child'}
          </button>

          {/* Zone 2: 5 concise single-line text links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-700">
            <button
              type="button"
              onClick={() => navGo('about')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                isAboutGroup ? 'border-[#0F2447] text-[#0F2447]' : 'border-transparent hover:text-[#0F2447]'
              }`}
            >
              About
            </button>
            <button
              type="button"
              onClick={() => navGo('academics')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                isAcademicsGroup ? 'border-[#0F2447] text-[#0F2447]' : 'border-transparent hover:text-[#0F2447]'
              }`}
            >
              Academics
            </button>
            <button
              type="button"
              onClick={() => navGo('admissions')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activePage === 'admissions' ? 'border-[#0F2447] text-[#0F2447]' : 'border-transparent hover:text-[#0F2447]'
              }`}
            >
              Admissions
            </button>
            <button
              type="button"
              onClick={() => navGo('news')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                isNewsGroup ? 'border-[#0F2447] text-[#0F2447]' : 'border-transparent hover:text-[#0F2447]'
              }`}
            >
              News & Gallery
            </button>
            <button
              type="button"
              onClick={() => navGo('contact')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activePage === 'contact' ? 'border-[#0F2447] text-[#0F2447]' : 'border-transparent hover:text-[#0F2447]'
              }`}
            >
              Contact
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenPortal}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] transition-colors whitespace-nowrap shrink-0"
            >
              Student Portal
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-stone-200 bg-[#FBF9F5] px-4 py-4 space-y-2">
            {(
              [
                ['home', 'Home'],
                ['about', 'About the School'],
                ['history', 'Our History'],
                ['vision', 'Vision & Mission'],
                ['management', 'School Management'],
                ['academics', 'Academic Programmes'],
                ['departments', 'Departments'],
                ['admissions', 'Admissions'],
                ['news', 'News & Announcements'],
                ['gallery', 'Campus Gallery'],
                ['contact', 'Contact Us'],
              ] as Array<[PublicPageId, string]>
            ).map(([pid, label]) => (
              <button
                key={pid}
                type="button"
                onClick={() => navGo(pid)}
                className={`block w-full text-left px-3 py-2 text-sm rounded-md ${
                  activePage === pid ? 'bg-[#0F2447] text-white font-medium' : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Secondary Sub-page Navigation Strip when browsing About / Academics / News */}
      {(isAboutGroup || isAcademicsGroup || isNewsGroup) && (
        <div className="bg-[#F3EFE7] border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center gap-2">
            {isAboutGroup &&
              (
                [
                  ['about', 'About the School'],
                  ['history', 'Our History'],
                  ['vision', 'Vision & Mission'],
                  ['management', 'School Management'],
                ] as Array<[PublicPageId, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => navGo(id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePage === id
                      ? 'bg-white text-[#0F2447] border border-stone-300 shadow-xs'
                      : 'text-stone-700 hover:text-[#0F2447]'
                  }`}
                >
                  {label}
                </button>
              ))}
            {isAcademicsGroup &&
              (
                [
                  ['academics', 'Academic Programmes'],
                  ['departments', 'Departments'],
                ] as Array<[PublicPageId, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => navGo(id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePage === id
                      ? 'bg-white text-[#0F2447] border border-stone-300 shadow-xs'
                      : 'text-stone-700 hover:text-[#0F2447]'
                  }`}
                >
                  {label}
                </button>
              ))}
            {isNewsGroup &&
              (
                [
                  ['news', 'News & Announcements'],
                  ['gallery', 'Campus Gallery'],
                ] as Array<[PublicPageId, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => navGo(id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePage === id
                      ? 'bg-white text-[#0F2447] border border-stone-300 shadow-xs'
                      : 'text-stone-700 hover:text-[#0F2447]'
                  }`}
                >
                  {label}
                </button>
              ))}
          </div>
        </div>
      )}

      {/* MAIN PAGE CONTENT */}
      <main className="flex-1">
        {/* ==================== HOME PAGE ==================== */}
        {activePage === 'home' && (
          <>
            {/* Hero Section */}
            <section className="border-b border-stone-200 bg-[#FBF9F5]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <div className="flex items-center gap-3 mb-4">
                    <img
                      src={s.crest_image_url || '/src/assets/images/school_crest_1796764923129.jpg'}
                      alt={`${s.school_name} Crest`}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 object-contain rounded border border-stone-200 bg-white p-0.5"
                    />
                    <p className="text-xs font-medium tracking-wide text-[#8C6229]">
                      {s.founded_year ? `Est. ${s.founded_year} · ` : ''}{s.school_motto}
                    </p>
                  </div>

                  <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F2447] leading-[1.15] text-balance">
                    {s.hero_headline || 'Raising Principled Scholars for a Changing World'}
                  </h1>

                  <p className="mt-5 text-base text-stone-700 leading-relaxed max-w-xl">
                    {s.hero_subtext}
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => navGo('admissions')}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] transition-colors whitespace-nowrap shrink-0"
                    >
                      Apply for Admission
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onOpenPortal}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-[#0F2447] bg-white border border-stone-300 rounded-md hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      Check Term Results
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-lg overflow-hidden border border-stone-200 bg-[#F3EFE7]">
                    <img
                      src={s.hero_image_url || '/src/assets/images/ng_campus_courtyard_1796835733922.jpg'}
                      alt="Dominion Child Secondary School Campus Courtyard"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Operational & Institutional Metrics Strip */}
              <div className="border-t border-stone-200 bg-[#F3EFE7]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
                  <div>
                    <p className="text-xs text-stone-500">WAEC & NECO Pass Rate</p>
                    <p className="font-mono font-bold text-lg text-[#0F2447] tabular-nums mt-0.5">98.6% 5-Credit Distinction</p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">Academic Structure</p>
                    <p className="font-semibold text-stone-900 mt-0.5">JSS 1–3 & SS 1–3 Streams</p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">Faculty-to-Student Ratio</p>
                    <p className="font-mono font-bold text-lg text-[#0F2447] tabular-nums mt-0.5">1 : 14 Mentorship</p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">Campus Location</p>
                    <p className="font-medium text-stone-900 mt-0.5 truncate">{s.school_address}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Principal's Welcome Section */}
            <section className="py-16 border-b border-stone-200 bg-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-4">
                  <div className="aspect-[3/4] rounded-lg overflow-hidden border border-stone-200 bg-[#F3EFE7] max-w-sm mx-auto">
                    <img
                      src={s.principal_photo_url || '/src/assets/images/ng_principal_portrait_1796835749902.jpg'}
                      alt={s.principal_name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <div className="lg:col-span-8 max-w-2xl">
                  <p className="text-xs font-medium tracking-wide text-[#8C6229] mb-2">
                    Office of the Principal
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2447] text-balance">
                    Welcome to {s.school_name}
                  </h2>
                  <p className="mt-5 text-base text-stone-700 leading-relaxed">
                    {s.principal_message}
                  </p>
                  <div className="mt-6 pt-5 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-stone-900">{s.principal_name}</p>
                      <p className="text-xs text-stone-500">{s.principal_credentials}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navGo('about')}
                      className="text-sm font-medium text-[#0F2447] hover:underline inline-flex items-center gap-1.5"
                    >
                      Read School History & Leadership
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Academic Highlights */}
            <section className="py-16 border-b border-stone-200 bg-[#FBF9F5]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
                  <div>
                    <p className="text-xs font-medium tracking-wide text-[#8C6229] mb-1">Academic Excellence</p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2447]">
                      Structured Secondary Pathways
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navGo('academics')}
                    className="text-sm font-medium text-[#0F2447] hover:underline inline-flex items-center gap-1"
                  >
                    Explore All Programmes <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white border border-stone-200 rounded-lg p-6">
                    <p className="text-xs font-mono text-[#8C6229] mb-2">01 · Junior Secondary (JSS 1–3)</p>
                    <h3 className="font-display text-xl font-semibold text-stone-900">Core Academic Mastery</h3>
                    <p className="mt-2.5 text-sm text-stone-600 leading-relaxed">
                      Broad-based instruction in Mathematics, English, Basic Science, Technology, Civic Education, and Digital Literacy culminating in BECE readiness.
                    </p>
                  </div>
                  <div className="bg-white border border-stone-200 rounded-lg p-6">
                    <p className="text-xs font-mono text-[#8C6229] mb-2">02 · Senior Secondary (SS 1–3)</p>
                    <h3 className="font-display text-xl font-semibold text-stone-900">Science, Humanities & Business</h3>
                    <p className="mt-2.5 text-sm text-stone-600 leading-relaxed">
                      Specialized subject streams supported by wet laboratories, quantitative tutorials, and structured preparation for WASSCE, NECO, and university matriculation.
                    </p>
                  </div>
                  <div className="bg-white border border-stone-200 rounded-lg p-6">
                    <p className="text-xs font-mono text-[#8C6229] mb-2">03 · Co-Curricular & Character</p>
                    <h3 className="font-display text-xl font-semibold text-stone-900">Leadership, Debate & Athletics</h3>
                    <p className="mt-2.5 text-sm text-stone-600 leading-relaxed">
                      Robotics Guild, Literary & Debating Society, Choir, Red Cross, and Inter-House Track & Field cultivate teamwork and resilience.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Latest News & Announcements */}
            <section className="py-16 border-b border-stone-200 bg-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
                  <div>
                    <p className="text-xs font-medium tracking-wide text-[#8C6229] mb-1">Campus Dispatches</p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2447]">
                      Latest News & Announcements
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navGo('news')}
                    className="text-sm font-medium text-[#0F2447] hover:underline inline-flex items-center gap-1"
                  >
                    View All Notices <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {siteData.announcements.slice(0, 3).map((item) => (
                    <article
                      key={item.id}
                      className="border border-stone-200 rounded-lg overflow-hidden bg-[#FBF9F5] flex flex-col"
                    >
                      {item.image_url && (
                        <div className="aspect-[4/3] bg-stone-200 overflow-hidden">
                          <img
                            src={item.image_url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="p-5 flex-1 flex flex-col">
                        <div className="text-xs text-stone-500 flex items-center gap-2">
                          <span className="font-medium text-[#8C6229]">{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.event_date}</span>
                        </div>
                        <h3 className="mt-2 font-display text-lg font-semibold text-stone-900 leading-snug">
                          {item.title}
                        </h3>
                        <p className="mt-2 text-sm text-stone-600 leading-relaxed flex-1">{item.summary}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedArticle(item);
                            onNavigate('news');
                          }}
                          className="mt-4 text-xs font-semibold text-[#0F2447] hover:underline text-left"
                        >
                          Read Full Notice →
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {/* Campus Facilities & Gallery Preview */}
            <section className="py-16 bg-[#FBF9F5]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
                  <div>
                    <p className="text-xs font-medium tracking-wide text-[#8C6229] mb-1">Learning Environment</p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2447]">
                      Campus Facilities & Gallery
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navGo('gallery')}
                    className="text-sm font-medium text-[#0F2447] hover:underline inline-flex items-center gap-1"
                  >
                    Open Full Gallery <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {galleryItems.slice(0, 4).map((g, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxItem(g)}
                      className="text-left group border border-stone-200 rounded-lg overflow-hidden bg-white"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-stone-100">
                        <img
                          src={g.imageUrl}
                          alt={g.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-stone-500">{g.category}</p>
                        <p className="font-semibold text-sm text-stone-900 mt-0.5">{g.title}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* ==================== ABOUT THE SCHOOL ==================== */}
        {activePage === 'about' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-3xl">
              <p className="text-xs font-medium text-[#8C6229] mb-2">About {s.school_name}</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447] text-balance">
                Purpose-Built Secondary Education Rooted in Character
              </h1>
              <p className="mt-4 text-base text-stone-700 leading-relaxed">{s.about_overview}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
              <div className="rounded-lg overflow-hidden border border-stone-200">
                <img
                  src="/src/assets/images/ng_science_lab_1796835734575.jpg"
                  alt="Science Laboratory"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover min-h-[260px]"
                />
              </div>
              <div className="bg-white border border-stone-200 rounded-lg p-7 flex flex-col justify-center space-y-4">
                <h2 className="font-display text-2xl font-bold text-[#0F2447]">Learning Environment & Facilities</h2>
                <ul className="space-y-3 text-sm text-stone-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                    <span>Dedicated Physics, Chemistry, and Biology laboratories equipped for individual student practicals.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                    <span>40-seat ICT, Programming & Robotics studio with supervised research access.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                    <span>14,000-volume Heritage Library Commons with quiet examination preparation alcoves.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                    <span>Full boarding houses, campus infirmary, and regulation 8-lane athletics complex.</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* ==================== OUR HISTORY ==================== */}
        {activePage === 'history' && (
          <section className="py-12 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-xs font-medium text-[#8C6229] mb-2">Institutional Heritage</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">Our History</h1>
            <p className="mt-3 text-base text-stone-700 max-w-2xl leading-relaxed">
              From our pioneer scholars in Etche to a respected Nigerian secondary academy, every milestone reflects faithful stewardship.
            </p>

            <div className="mt-10 divide-y divide-stone-200 border-y border-stone-200 bg-white rounded-lg">
              {historyItems.map((h, i) => (
                <div key={i} className="p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-baseline">
                  <div className="sm:col-span-2 font-mono text-lg font-bold text-[#8C6229] tabular-nums">{h.year}</div>
                  <div className="sm:col-span-10">
                    <h3 className="font-display text-xl font-semibold text-[#0F2447]">{h.title}</h3>
                    <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{h.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==================== VISION & MISSION ==================== */}
        {activePage === 'vision' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div>
              <p className="text-xs font-medium text-[#8C6229] mb-2">Guiding Mandate</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">Vision, Mission & Core Values</h1>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[#0F2447] text-white rounded-lg p-8">
                <p className="text-xs uppercase tracking-wider text-amber-200/90 font-medium">Our Vision</p>
                <p className="mt-3 font-display text-xl leading-relaxed">{s.vision_statement}</p>
              </div>
              <div className="bg-white border border-stone-200 rounded-lg p-8">
                <p className="text-xs uppercase tracking-wider text-[#8C6229] font-medium">Our Mission</p>
                <p className="mt-3 font-display text-xl text-stone-900 leading-relaxed">{s.mission_statement}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {coreValues.map((v, idx) => (
                <div key={idx} className="bg-white border border-stone-200 rounded-lg p-6">
                  <p className="font-mono text-xs text-[#8C6229]">0{idx + 1}</p>
                  <h3 className="font-display text-lg font-semibold text-[#0F2447] mt-1">{v.title}</h3>
                  <p className="mt-2 text-sm text-stone-600 leading-relaxed">{v.detail}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==================== SCHOOL MANAGEMENT ==================== */}
        {activePage === 'management' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#8C6229] mb-2">Governance & Leadership</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">School Management Team</h1>
              <p className="mt-3 text-base text-stone-700">
                Our academic and pastoral leadership brings decades of classroom excellence, curriculum supervision, and institutional accountability.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {managementTeam.map((m, idx) => (
                <div key={idx} className="bg-white border border-stone-200 rounded-lg p-6 flex gap-5 items-start">
                  {idx === 0 ? (
                    <img
                      src={s.principal_photo_url || '/src/assets/images/ng_principal_portrait_1796835749902.jpg'}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-24 object-cover rounded border border-stone-200 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-24 rounded border border-stone-200 bg-[#F3EFE7] flex items-center justify-center shrink-0">
                      <Users className="w-7 h-7 text-[#0F2447]" />
                    </div>
                  )}
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#0F2447]">{m.name}</h3>
                    <p className="text-sm font-medium text-[#8C6229]">{m.role}</p>
                    <p className="text-xs text-stone-500 mt-0.5">{m.qualifications}</p>
                    <p className="text-sm text-stone-600 mt-2.5 leading-relaxed">{m.bio}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==================== ACADEMIC PROGRAMMES ==================== */}
        {activePage === 'academics' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-3xl">
              <p className="text-xs font-medium text-[#8C6229] mb-2">Curriculum & Calendar</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">Academic Programmes</h1>
              <p className="mt-3 text-base text-stone-700 leading-relaxed">
                Instruction is structured into Junior Secondary (JSS 1–3) and Senior Secondary (SS 1–3), supported by continuous diagnostic assessment (40%) and terminal examinations (60%).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-stone-200 rounded-lg p-7 space-y-4">
                <div className="flex items-center gap-2 text-[#0F2447]">
                  <BookOpen className="w-5 h-5" />
                  <h2 className="font-display text-2xl font-bold">Junior Secondary School (JSS 1 – JSS 3)</h2>
                </div>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Students build strong foundations across English Language, Mathematics, Basic Science & Technology, Civic Education, Business Studies, Agricultural Science, French, and Coding.
                </p>
                <div className="pt-3 border-t border-stone-200 text-xs text-stone-600">
                  Arms available: Gold & Silver · External Milestone: Basic Education Certificate Examination (BECE)
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-lg p-7 space-y-4">
                <div className="flex items-center gap-2 text-[#0F2447]">
                  <GraduationCap className="w-5 h-5" />
                  <h2 className="font-display text-2xl font-bold">Senior Secondary School (SS 1 – SS 3)</h2>
                </div>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Learners select specialized pathways in Science, Humanities, or Commercial Studies alongside compulsory core courses in English, Mathematics, Civic Education, and ICT.
                </p>
                <div className="pt-3 border-t border-stone-200 text-xs text-stone-600">
                  External Milestones: WASSCE, NECO SSCE & UTME University Matriculation Readiness
                </div>
              </div>
            </div>

            {/* Active Subjects Catalog from DB */}
            <div className="bg-white border border-stone-200 rounded-lg p-7">
              <h2 className="font-display text-2xl font-bold text-[#0F2447] mb-4">Registered Academic Subjects</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {siteData.subjects.map((sub) => (
                  <div key={sub.id} className="border border-stone-200 rounded-md p-4 bg-[#FBF9F5]">
                    <p className="font-mono text-xs text-[#8C6229]">{sub.code} · {sub.is_core ? 'Core' : 'Stream Elective'}</p>
                    <p className="font-semibold text-sm text-stone-900 mt-1">{sub.name}</p>
                    <p className="text-xs text-stone-500 mt-1">{sub.department}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* School Calendar */}
            <div className="bg-white border border-stone-200 rounded-lg p-7">
              <div className="flex items-center gap-2 text-[#0F2447] mb-4">
                <Calendar className="w-5 h-5" />
                <h2 className="font-display text-2xl font-bold">Academic Calendar Highlights</h2>
              </div>
              <div className="divide-y divide-stone-200">
                {calendarItems.map((c, idx) => (
                  <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-xs font-semibold text-[#0F2447] min-w-[120px] tabular-nums">{c.date}</span>
                      <span className="font-medium text-stone-900">{c.event}</span>
                    </div>
                    <span className="text-xs text-stone-500">{c.category}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ==================== DEPARTMENTS ==================== */}
        {activePage === 'departments' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#8C6229] mb-2">Faculty Faculties</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">Academic Departments</h1>
              <p className="mt-3 text-base text-stone-700">
                Each department is chaired by a senior subject specialist coordinating laboratory practicals, syllabus pacing, and continuous assessment moderation.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {departments.map((d, idx) => (
                <div key={idx} className="bg-white border border-stone-200 rounded-lg p-6 space-y-2.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-display text-xl font-bold text-[#0F2447]">{d.name}</h2>
                    <span className="text-xs text-stone-500 shrink-0">HOD: {d.head}</span>
                  </div>
                  <p className="text-xs font-medium text-[#8C6229]">{d.subjects}</p>
                  <p className="text-sm text-stone-600 leading-relaxed">{d.summary}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==================== ADMISSIONS ==================== */}
        {activePage === 'admissions' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-medium text-[#8C6229] mb-2">Admissions Office</p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">
                  Join Dominion Child Secondary School
                </h1>
                <p className="mt-3 text-sm text-stone-700 leading-relaxed">
                  We welcome applications for JSS 1, JSS 2, SS 1, and qualified transfer candidates. Merit scholarships are available to top entrance exam candidates.
                </p>
              </div>

              <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-3">
                <h2 className="font-display text-lg font-bold text-[#0F2447]">Entry Requirements</h2>
                <ul className="space-y-2.5 text-sm text-stone-700">
                  {admissionReqs.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <Award className="w-4 h-4 text-[#8C6229] mt-0.5 shrink-0" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#F3EFE7] border border-stone-200 rounded-lg p-5 text-xs text-stone-700 space-y-1.5">
                <p className="font-semibold text-[#0F2447]">Admissions Desk Hours</p>
                <p>{s.office_hours} · {s.school_phone}</p>
                <p>{s.school_email}</p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="bg-white border border-stone-200 rounded-lg p-6 sm:p-8">
                <h2 className="font-display text-2xl font-bold text-[#0F2447] mb-1">Online Admission Application</h2>
                <p className="text-xs text-stone-500 mb-6">
                  Submit candidate details below to receive an official Admissions Reference Code.
                </p>

                {admState.referenceCode ? (
                  <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
                    <div className="flex items-center gap-2 text-[#14532D] font-semibold">
                      <CheckCircle2 className="w-5 h-5" />
                      Application Submitted Successfully
                    </div>
                    <p className="text-sm text-stone-700">
                      Your application has been recorded by the Admissions Office. Please retain your reference code for entrance examination verification:
                    </p>
                    <p className="font-mono text-lg font-bold text-[#0F2447] bg-white px-4 py-2 rounded border border-emerald-200 inline-block">
                      {admState.referenceCode}
                    </p>
                    <div>
                      <button
                        type="button"
                        onClick={() => setAdmState({ loading: false, error: '', referenceCode: '' })}
                        className="text-xs font-medium text-[#0F2447] hover:underline"
                      >
                        Submit another application
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleAdmissionSubmit} className="space-y-4">
                    {admState.error && (
                      <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
                        {admState.error}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Candidate Full Name *</label>
                        <input
                          required
                          value={admForm.applicantName}
                          onChange={(e) => setAdmForm({ ...admForm, applicantName: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Date of Birth *</label>
                        <input
                          required
                          type="date"
                          value={admForm.dateOfBirth}
                          onChange={(e) => setAdmForm({ ...admForm, dateOfBirth: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Gender *</label>
                        <select
                          value={admForm.gender}
                          onChange={(e) => setAdmForm({ ...admForm, gender: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        >
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Target Class *</label>
                        <select
                          value={admForm.targetClass}
                          onChange={(e) => setAdmForm({ ...admForm, targetClass: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        >
                          {siteData.classes.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Current / Previous School *</label>
                      <input
                        required
                        value={admForm.previousSchool}
                        onChange={(e) => setAdmForm({ ...admForm, previousSchool: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Parent / Guardian Name *</label>
                        <input
                          required
                          value={admForm.guardianName}
                          onChange={(e) => setAdmForm({ ...admForm, guardianName: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Guardian Phone *</label>
                        <input
                          required
                          value={admForm.guardianPhone}
                          onChange={(e) => setAdmForm({ ...admForm, guardianPhone: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Guardian Email *</label>
                        <input
                          required
                          type="email"
                          value={admForm.guardianEmail}
                          onChange={(e) => setAdmForm({ ...admForm, guardianEmail: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Additional Notes / Boarding Preference</label>
                      <textarea
                        rows={3}
                        value={admForm.notes}
                        onChange={(e) => setAdmForm({ ...admForm, notes: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={admState.loading}
                      className="px-6 py-2.5 text-sm font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] disabled:opacity-60 transition-colors"
                    >
                      {admState.loading ? 'Submitting Application...' : 'Submit Admission Application'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ==================== NEWS & ANNOUNCEMENTS ==================== */}
        {activePage === 'news' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#8C6229] mb-2">School Dispatches</p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">News & Announcements</h1>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#F3EFE7] rounded-lg border border-stone-200">
                {['All', 'Academic', 'Admissions', 'Achievements', 'General'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setNewsCategory(cat);
                      setSelectedArticle(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      newsCategory === cat ? 'bg-white text-[#0F2447] shadow-xs' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {selectedArticle ? (
              <article className="bg-white border border-stone-200 rounded-lg p-6 sm:p-10 max-w-4xl">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(null)}
                  className="text-xs font-medium text-[#0F2447] hover:underline mb-4 inline-block"
                >
                  ← Back to All Announcements
                </button>
                <div className="text-xs text-stone-500 flex items-center gap-2">
                  <span className="font-medium text-[#8C6229]">{selectedArticle.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{selectedArticle.event_date}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2447] mt-2">
                  {selectedArticle.title}
                </h2>
                {selectedArticle.image_url && (
                  <div className="my-6 aspect-[16/9] rounded-lg overflow-hidden border border-stone-200">
                    <img
                      src={selectedArticle.image_url}
                      alt={selectedArticle.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <p className="text-base text-stone-700 leading-relaxed whitespace-pre-line">
                  {selectedArticle.content}
                </p>
              </article>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {siteData.announcements
                  .filter((a) => newsCategory === 'All' || a.category === newsCategory)
                  .map((item) => (
                    <article
                      key={item.id}
                      className="bg-white border border-stone-200 rounded-lg overflow-hidden flex flex-col"
                    >
                      {item.image_url && (
                        <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
                          <img
                            src={item.image_url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="p-5 flex-1 flex flex-col">
                        <div className="text-xs text-stone-500 flex items-center gap-2">
                          <span className="font-medium text-[#8C6229]">{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.event_date}</span>
                        </div>
                        <h2 className="font-display text-lg font-semibold text-stone-900 mt-2">{item.title}</h2>
                        <p className="text-sm text-stone-600 mt-2 flex-1 leading-relaxed">{item.summary}</p>
                        <button
                          type="button"
                          onClick={() => setSelectedArticle(item)}
                          className="mt-4 text-xs font-semibold text-[#0F2447] hover:underline text-left"
                        >
                          Read Full Announcement →
                        </button>
                      </div>
                    </article>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* ==================== GALLERY ==================== */}
        {activePage === 'gallery' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#8C6229] mb-2">Visual Archive</p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">Campus Gallery</h1>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#F3EFE7] rounded-lg border border-stone-200">
                {['All', ...Array.from(new Set(galleryItems.map((g) => g.category)))].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGalleryCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      galleryCategory === cat ? 'bg-white text-[#0F2447] shadow-xs' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {galleryItems
                .filter((g) => galleryCategory === 'All' || g.category === galleryCategory)
                .map((g, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightboxItem(g)}
                    className="text-left bg-white border border-stone-200 rounded-lg overflow-hidden group"
                  >
                    <div className="aspect-[16/10] bg-stone-100 overflow-hidden">
                      <img
                        src={g.imageUrl}
                        alt={g.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                    <div className="p-5">
                      <p className="text-xs text-[#8C6229] font-medium">{g.category}</p>
                      <h2 className="font-display text-xl font-semibold text-[#0F2447] mt-1">{g.title}</h2>
                      <p className="text-sm text-stone-600 mt-1">{g.caption}</p>
                    </div>
                  </button>
                ))}
            </div>
          </section>
        )}

        {/* ==================== CONTACT US + GOOGLE MAPS ==================== */}
        {activePage === 'contact' && (
          <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#8C6229] mb-2">Reach Our Campus</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2447]">Contact Us</h1>
              <p className="mt-3 text-base text-stone-700">
                Direct admissions questions, parent inquiries, or transcript verifications to our administrative office.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4 text-sm">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-[#0F2447] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Campus Address</p>
                      <p className="text-stone-600 mt-0.5">{s.school_address}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Phone className="w-5 h-5 text-[#0F2447] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Telephone</p>
                      <p className="text-stone-600 mt-0.5 font-mono tabular-nums">{s.school_phone}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Mail className="w-5 h-5 text-[#0F2447] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Official Email</p>
                      <p className="text-stone-600 mt-0.5">{s.school_email}</p>
                      <p className="text-xs text-stone-500">Registrar: {s.portal_email}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-[#0F2447] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-stone-900">Office Hours</p>
                      <p className="text-stone-600 mt-0.5">{s.office_hours}</p>
                    </div>
                  </div>
                </div>

                {/* Interactive Google Maps Platform Campus Map */}
                <CampusMap
                  schoolName={s.school_name}
                  address={s.school_address}
                  phone={s.school_phone}
                  lat={Number(s.campus_lat) || 5.042}
                  lng={Number(s.campus_lng) || 7.056}
                />
              </div>

              <div className="lg:col-span-7">
                <div className="bg-white border border-stone-200 rounded-lg p-6 sm:p-8">
                  <h2 className="font-display text-2xl font-bold text-[#0F2447] mb-1">Send an Inquiry</h2>
                  <p className="text-xs text-stone-500 mb-6">
                    Messages are logged directly with the School Secretariat.
                  </p>

                  {contactState.success && (
                    <div className="mb-4 p-4 bg-emerald-50 border border-emerald-200 text-[#14532D] text-sm rounded-md flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                      <span>{contactState.success}</span>
                    </div>
                  )}
                  {contactState.error && (
                    <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
                      {contactState.error}
                    </div>
                  )}

                  <form onSubmit={handleContactSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Your Name *</label>
                        <input
                          required
                          value={contactForm.fullName}
                          onChange={(e) => setContactForm({ ...contactForm, fullName: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Email Address *</label>
                        <input
                          required
                          type="email"
                          value={contactForm.email}
                          onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Phone Number</label>
                        <input
                          value={contactForm.phone}
                          onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Subject *</label>
                        <input
                          required
                          value={contactForm.subject}
                          onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Message *</label>
                      <textarea
                        required
                        rows={5}
                        value={contactForm.message}
                        onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2447]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={contactState.loading}
                      className="px-6 py-2.5 text-sm font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] disabled:opacity-60 transition-colors"
                    >
                      {contactState.loading ? 'Sending Message...' : 'Send Message'}
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="bg-white rounded-lg max-w-3xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[16/10] bg-stone-900">
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F2447]">{lightboxItem.title}</h3>
                <p className="text-sm text-stone-600">{lightboxItem.caption}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 rounded-md hover:bg-stone-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quiet Institutional Footer */}
      <footer className="bg-[#0F2447] text-stone-200 border-t border-[#1E3A6D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <p className="font-display text-xl font-bold text-white">{s.school_name}</p>
            <p className="text-xs text-stone-300 leading-relaxed">{s.school_motto}</p>
            <p className="text-xs text-stone-400">{s.school_address}</p>
          </div>

          <div>
            <p className="font-semibold text-white mb-3 text-xs uppercase tracking-wider">The School</p>
            <ul className="space-y-2 text-xs text-stone-300">
              <li><button type="button" onClick={() => navGo('about')} className="hover:text-white">About the School</button></li>
              <li><button type="button" onClick={() => navGo('history')} className="hover:text-white">Our History</button></li>
              <li><button type="button" onClick={() => navGo('vision')} className="hover:text-white">Vision & Mission</button></li>
              <li><button type="button" onClick={() => navGo('management')} className="hover:text-white">School Management</button></li>
            </ul>
          </div>

          <div>
            <p className="font-semibold text-white mb-3 text-xs uppercase tracking-wider">Academics & Campus</p>
            <ul className="space-y-2 text-xs text-stone-300">
              <li><button type="button" onClick={() => navGo('academics')} className="hover:text-white">Academic Programmes</button></li>
              <li><button type="button" onClick={() => navGo('departments')} className="hover:text-white">Departments</button></li>
              <li><button type="button" onClick={() => navGo('admissions')} className="hover:text-white">Admissions</button></li>
              <li><button type="button" onClick={() => navGo('gallery')} className="hover:text-white">Campus Gallery</button></li>
            </ul>
          </div>

          <div>
            <p className="font-semibold text-white mb-3 text-xs uppercase tracking-wider">Portals & Contact</p>
            <ul className="space-y-2 text-xs text-stone-300">
              <li>
                <button type="button" onClick={onOpenPortal} className="inline-flex items-center gap-1.5 text-amber-200 hover:text-white font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" /> Student & Staff Portal
                </button>
              </li>
              <li><button type="button" onClick={() => navGo('news')} className="hover:text-white">News & Announcements</button></li>
              <li><button type="button" onClick={() => navGo('contact')} className="hover:text-white">Contact & Campus Map</button></li>
              <li className="text-stone-400 font-mono">{s.school_phone}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[#1E3A6D] py-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-stone-400">
          <span>© {new Date().getFullYear()} {s.school_name}. All rights reserved.</span>
          <span>Student Result Management System</span>
        </div>
      </footer>
    </div>
  );
}
