import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

const pill = 'inline-flex items-center min-h-[44px] px-3 rounded border border-white hover:bg-red-900';

// No sidebar: a slim top bar only. Staff tools appear on the Front Page after sign-in.
export default function Layout() {
  const { profile, role, signOut } = useAuth();
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-maroon text-white">
        <div className="max-w-5xl mx-auto px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="font-bold text-lg">WILDLoCATe <span className="font-normal text-sm">Campus Lost &amp; Found</span></Link>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {pathname !== '/' && <Link to="/" className={pill}>← Front page</Link>}
            {profile ? (
              <>
                <span>{profile.fullName} · {role}</span>
                <button type="button" onClick={signOut} className={pill}>Sign out</button>
              </>
            ) : (
              pathname !== '/signin' && <Link to="/signin" className={pill}>Staff sign in</Link>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1 w-full max-w-5xl mx-auto p-6"><Outlet /></main>
    </div>
  );
}
