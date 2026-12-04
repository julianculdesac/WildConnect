import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { HOME } from '../lib/roles.js';

const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

// SC-02: Faculty and the Administrator only. Same error for a bad password and an unknown email (UC-01 3a).
export default function SignIn() {
  const { signIn, role } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (role) return <Navigate to={HOME[role]} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await signIn(email.trim(), password);
      navigate(HOME[r]);
    } catch (err) {
      if (err.code === 'account-disabled') setError('This account is disabled.');
      else if (err.code === 'auth/network-request-failed') setError('Sign-in is unavailable. Try again later.');
      else setError('Email or password is incorrect.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div className="bg-[var(--wc-surface)] text-[var(--wc-ink)] rounded-3xl border border-[var(--wc-border)] shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--wc-border)] bg-[var(--wc-recessed)]">
          <h1 className="text-lg font-extrabold text-[var(--wc-ink)]">Staff Sign In</h1>
          <p className="text-xs text-[var(--wc-muted)] mt-0.5">
            Authorized department &amp; library custodians only. Students do not need an account.
          </p>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4">
          {useEmulators && (
            <div className="p-3 rounded-xl bg-[var(--wc-amber-bg)] border border-[var(--wc-amber-border)] text-xs text-[var(--wc-amber-ink)] space-y-1">
              <div className="font-semibold">Running in emulator mode. Do not use with production credentials.</div>
              <div className="font-mono text-[11px]">Admin: admin@test.local / Admin123!</div>
              <div className="font-mono text-[11px]">Faculty: faculty@test.local / Faculty123!</div>
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Institutional email
            </label>
            <input
              id="email"
              className="field"
              type="email"
              required
              placeholder="staff@campus.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Password
            </label>
            <input
              id="password"
              className="field"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Link
              to="/"
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[var(--wc-muted)] hover:bg-[var(--wc-recessed)] transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] disabled:opacity-50 transition-colors shadow-sm"
            >
              {busy ? 'Signing in…' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--wc-maroon-text)] mb-3">Who signs in</h2>
        <table className="grid-table !mb-0">
          <thead>
            <tr>
              <th>Role</th>
              <th>Account</th>
              <th>Sign-in</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-semibold">Faculty</td>
              <td>Created by the Administrator</td>
              <td>Yes</td>
            </tr>
            <tr>
              <td className="font-semibold">Administrator</td>
              <td>One account only</td>
              <td>Yes</td>
            </tr>
            <tr>
              <td className="font-semibold">Student</td>
              <td>None</td>
              <td>Not needed</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
