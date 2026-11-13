import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

const NAV = {
  guest: [['/', 'Front Page'], ['/search', 'Search Found Items'], ['/status', 'Check Claim Status'], ['/signin', 'Sign In']],
  Faculty: [['/register', 'Register Found Item'], ['/my-items', 'My Items']],
  Administrator: [['/claims', 'Claim Queue'], ['/register', 'Register Found Item'], ['/items', 'Item Management'], ['/faculty', 'Faculty Accounts'], ['/log', 'Audit Log'], ['/reports', 'Reports']],
};

const base = 'block px-4 py-3 border-l-4 text-sm text-left w-full';
const linkClass = ({ isActive }) =>
  `${base} ${isActive ? 'bg-slate-900 border-red-600 text-white font-semibold' : 'border-transparent text-gray-200 hover:bg-slate-700'}`;

export default function Layout() {
  const { role, profile, signOut } = useAuth();
  const items = NAV[role] ?? NAV.guest;
  return (
    <div className="flex flex-wrap min-h-screen">
      <aside className="w-52 shrink-0 bg-slate-800 text-white py-4 flex flex-col">
        <div className="px-4 pb-3 font-bold">WILDLoCATe</div>
        <nav aria-label="Main">
          {items.map(([to, label]) => (
            <NavLink key={to} to={to} end className={linkClass}>{label}</NavLink>
          ))}
          {role && <button type="button" onClick={signOut} className={`${base} border-transparent text-gray-200 hover:bg-slate-700`}>Sign Out</button>}
        </nav>
        {profile && <div className="mt-auto px-4 pt-6 text-xs text-gray-300">{profile.fullName}<br />{role}</div>}
      </aside>
      <main className="flex-1 min-w-0 p-6"><Outlet /></main>
    </div>
  );
}
