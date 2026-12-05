import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import ClaimLookup from './ClaimLookup.jsx';
import ModeLoadingOverlay from './ModeLoadingOverlay.jsx';

const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

const STAFF_NAV = {
  Faculty: [
    ['/', 'Front Page'],
    ['/register', 'Register Found Item'],
    ['/my-items', 'My Items'],
  ],
  Administrator: [
    ['/', 'Front Page'],
    ['/claims', 'Claim Queue'],
    ['/register', 'Register Found Item'],
    ['/items', 'Item Management'],
    ['/faculty', 'Faculty Accounts'],
    ['/log', 'Audit Log'],
  ],
};

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'ST';
}

export default function Layout() {
  const { profile, role, signOut, switching } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [sidebarMounted, setSidebarMounted] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('wildlocate-theme') === 'dark';
    } catch {
      return false;
    }
  });

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
    setTimeout(() => setSidebarMounted(false), 300);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('wildlocate-theme', dark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [dark]);

  useEffect(() => {
    if (!sidebarMounted) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeSidebar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarMounted, closeSidebar]);

  function toggleDarkMode(e) {
    const next = !dark;
    if (!document.startViewTransition || !e) {
      setDark(next);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    document.documentElement.classList.add('no-theme-transition');
    const t = document.startViewTransition(() => {
      flushSync(() => setDark(next));
      document.documentElement.classList.toggle('dark', next);
    });
    t.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    });
    t.finished.finally(() => {
      document.documentElement.classList.remove('no-theme-transition');
    });
  }

  // Back to the public Front Page first, so signing out never lands on a staff-only route.
  function handleSignOut() {
    navigate('/');
    signOut();
  }

  function openSidebar() {
    setSidebarMounted(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setSidebarOpen(true)));
  }

  const navLinks = STAFF_NAV[role] ?? null;

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden">
      <img
        src="./wildcat-logo.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none fixed left-0 top-1/2 -translate-y-1/2 -translate-x-1/4 w-[340px] sm:w-[480px] opacity-[0.08] z-0"
      />
      <img
        src="./wildcat-logo.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none fixed right-0 bottom-0 translate-x-1/4 translate-y-1/4 w-[320px] sm:w-[440px] opacity-[0.08] z-0"
      />

      {useEmulators && !bannerDismissed && (
        <div className="relative z-10 bg-[var(--wc-amber-bg)] border-b border-[var(--wc-amber-border)] text-[var(--wc-amber-ink)] text-xs sm:text-sm transition-all">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-200/90 text-amber-900 border border-amber-300">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                Emulator Mode
              </span>
              <span>Running in emulator mode. Do not use with production credentials.</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss emulator notice"
              className="p-1 rounded-lg text-[var(--wc-amber-icon)] hover:text-[var(--wc-amber-ink)] hover:bg-amber-200/70 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      <header className="bg-[var(--wc-surface)]/95 backdrop-blur-md border-b border-[var(--wc-border)] sticky top-0 z-30 transition-colors">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-[76px] flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3.5 group focus:outline-none">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#7A1C2A] text-white flex items-center justify-center shadow-sm group-hover:bg-[#631521] transition-colors">
              <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M7.2 3.2L9.8 5.6C10.5 5.35 11.23 5.2 12 5.2C12.77 5.2 13.5 5.35 14.2 5.6L16.8 3.2L17.3 7.6C18.35 8.85 19 10.45 19 12.2C19 16.4 14.5 20.1 12 21.5C9.5 20.1 5 16.4 5 12.2C5 10.45 5.65 8.85 6.7 7.6L7.2 3.2Z"
                  fill="#D99B26"
                />
                <circle cx="11.3" cy="11.4" r="2.6" fill="#FFFFFF" stroke="#7A1C2A" strokeWidth="1.6" />
                <path d="M13.2 13.3L15.6 15.7" stroke="#7A1C2A" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-extrabold tracking-tight leading-none text-[var(--wc-ink)]">
                <span className="text-[#D99B26]">WILD</span>Lo<span className="text-[var(--wc-maroon-text)]">CAT</span>e
              </div>
              <p className="text-xs sm:text-[13px] font-medium text-[var(--wc-muted)] mt-0.5 tracking-wide">
                Campus Lost &amp; Found
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
            {pathname !== '/' && (
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[var(--wc-ink)] bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] hover:bg-[var(--wc-hover)] transition-all"
              >
                ← Front page
              </Link>
            )}

            {profile ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#7A1C2A] hover:bg-[#631521] transition-all shadow-sm"
              >
                <svg className="w-4 h-4 text-[#D99B26]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                </svg>
                <span>Sign out</span>
              </button>
            ) : (
              pathname !== '/signin' && (
                <Link
                  to="/signin"
                  className="inline-flex items-center gap-2 px-4 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#7A1C2A] hover:bg-[#631521] transition-all shadow-sm"
                >
                  <svg className="w-5 h-5 text-[#D99B26] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                  </svg>
                  <span>Staff sign in</span>
                </Link>
              )
            )}

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] text-[var(--wc-toggle-icon)] hover:bg-[var(--wc-hover)] transition-all"
            >
              {dark ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Floating Hamburger Menu Button (NOT on Top Bar) for signed-in staff */}
      {navLinks && (
        <button
          type="button"
          onClick={openSidebar}
          aria-label="Open staff menu"
          className="fixed top-24 left-4 z-30 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--wc-surface)]/95 backdrop-blur-md border border-[var(--wc-border-strong)] text-[var(--wc-ink)] shadow-lg hover:bg-[var(--wc-recessed)] hover:border-[#7A1C2A]/50 transition-all"
        >
          <svg className="w-5 h-5 text-[var(--wc-maroon-text)]" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
          </svg>
          <span className="text-xs font-bold hidden sm:inline">Menu</span>
        </button>
      )}

      {/* Overlay Staff Sidebar */}
      {sidebarMounted && navLinks && (
        <>
          <div
            className={`fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm transition-opacity duration-300 ${
              sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            onClick={closeSidebar}
          />
          <aside
            aria-label="Staff navigation"
            className={`fixed inset-y-0 left-0 z-50 w-72 bg-[var(--wc-surface)] border-r border-[var(--wc-border)] shadow-2xl transform transition-transform duration-300 ease-out flex flex-col ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            <div className="px-5 py-5 border-b border-[var(--wc-border)] bg-[var(--wc-recessed)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#7A1C2A] flex items-center justify-center">
                  <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M7.2 3.2L9.8 5.6C10.5 5.35 11.23 5.2 12 5.2C12.77 5.2 13.5 5.35 14.2 5.6L16.8 3.2L17.3 7.6C18.35 8.85 19 10.45 19 12.2C19 16.4 14.5 20.1 12 21.5C9.5 20.1 5 16.4 5 12.2C5 10.45 5.65 8.85 6.7 7.6L7.2 3.2Z"
                      fill="#D99B26"
                    />
                    <circle cx="11.3" cy="11.4" r="2.6" fill="#FFFFFF" stroke="#7A1C2A" strokeWidth="1.6" />
                    <path d="M13.2 13.3L15.6 15.7" stroke="#7A1C2A" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </div>
                <span className="font-extrabold text-base text-[var(--wc-ink)]">
                  <span className="text-[#D99B26]">WILD</span>Lo<span className="text-[var(--wc-maroon-text)]">CAT</span>e
                </span>
              </div>
              <button
                type="button"
                onClick={closeSidebar}
                aria-label="Close menu"
                className="p-2 rounded-xl text-[var(--wc-muted)] hover:bg-[var(--wc-hover)]"
              >
                ✕
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-4 space-y-1.5">
              {navLinks.map(([to, label]) => {
                const active = pathname === to;
                return (
                  <Link
                    key={to}
                    to={to}
                    onClick={closeSidebar}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#7A1C2A] text-white'
                        : 'text-[var(--wc-ink)] hover:bg-[var(--wc-recessed)]'
                    }`}
                  >
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>

            {profile && (
              <div className="mt-auto p-4 border-t border-[var(--wc-border)] bg-[var(--wc-recessed)]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--wc-muted)] mb-2">
                  Current User
                </div>
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--wc-surface)] border border-[var(--wc-border)]">
                  <div className="w-10 h-10 rounded-xl bg-[#7A1C2A] text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {initials(profile.fullName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[var(--wc-ink)] truncate">{profile.fullName}</div>
                    <span className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--wc-gold-tint)] text-[var(--wc-amber-ink)] border border-amber-300">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          role === 'Administrator' ? 'bg-amber-600' : 'bg-emerald-600'
                        }`}
                      />
                      {role}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </>
      )}

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 sm:py-10">
        <Outlet />
      </main>

      <footer className="relative z-10 border-t border-[var(--wc-border)] bg-[var(--wc-footer)] mt-12 transition-colors">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--wc-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--wc-ink)]">
              <span className="text-[#D99B26]">WILD</span>Lo<span className="text-[var(--wc-maroon-text)]">CAT</span>e
            </span>
            <span>·</span>
            <span>Departmental Campus Lost &amp; Found Portal</span>
          </div>
          <div>Need assistance? Visit the Department Admin Desk or Library Front Counter.</div>
        </div>
      </footer>

      <button
        type="button"
        onClick={() => setLookupOpen(true)}
        className="fixed bottom-6 right-6 z-30 inline-flex items-center gap-2.5 px-5 py-3.5 rounded-full text-sm sm:text-base font-bold text-[#1E2430] bg-[#D99B26] border-2 border-[#B37C16] shadow-xl hover:bg-[#C2881E] hover:shadow-2xl transition-all"
      >
        <svg className="w-5 h-5 text-[#7A1C2A] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span>Check claim status</span>
      </button>

      {lookupOpen && <ClaimLookup onClose={() => setLookupOpen(false)} />}

      <ModeLoadingOverlay mode={switching} />
    </div>
  );
}