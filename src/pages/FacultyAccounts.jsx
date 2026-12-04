import { useEffect, useState } from 'react';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signOut as fbSignOut } from 'firebase/auth';
import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../auth/AuthContext.jsx';

const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getSecondaryAuth() {
  const name = 'faculty-creator';
  const existing = getApps().find((a) => a.name === name);
  if (existing) return getAuth(existing);
  const secondaryApp = initializeApp(getApp().options, name);
  const secondaryAuth = getAuth(secondaryApp);
  if (useEmulators) {
    connectAuthEmulator(secondaryAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return secondaryAuth;
}

// SC-11: Faculty Accounts (Administrator only)
export default function FacultyAccounts() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    return onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setError(false);
        const list = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
        list.sort((a, b) => {
          if (a.role !== b.role) return a.role === 'Faculty' ? -1 : 1;
          return (a.fullName ?? '').localeCompare(b.fullName ?? '');
        });
        setAccounts(list);
      },
      () => setError(true)
    );
  }, []);

  async function addFaculty(e) {
    e.preventDefault();
    if (busy) return;
    const nameTrim = fullName.trim();
    const emailTrim = email.trim().toLowerCase();

    if (!nameTrim) {
      setFormError('Enter the faculty member’s full name.');
      return;
    }
    if (!EMAIL_RE.test(emailTrim)) {
      setFormError('Enter a valid institutional email address.');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    setFormError('');
    setNotice('');
    try {
      const secondaryAuth = getSecondaryAuth();
      const cred = await createUserWithEmailAndPassword(secondaryAuth, emailTrim, password);
      const newUid = cred.user.uid;
      await fbSignOut(secondaryAuth);

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', newUid), {
        fullName: nameTrim,
        email: emailTrim,
        role: 'Faculty',
        isActive: true,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(collection(db, 'activityLog')), {
        actorId: user.uid,
        actorRole: 'Administrator',
        action: 'CreateFaculty',
        targetType: 'User',
        targetId: newUid,
        timestamp: serverTimestamp(),
        details: emailTrim,
      });
      await batch.commit();

      setFullName('');
      setEmail('');
      setPassword('');
      setNotice(`Faculty account created for ${nameTrim} (${emailTrim}).`);
    } catch (err) {
      if (err.code === 'auth/email-already-in-use') {
        setFormError('An account with this institutional email already exists.');
      } else if (err.code === 'auth/weak-password') {
        setFormError('Choose a stronger password (at least 6 characters).');
      } else {
        setFormError(err.message || 'Could not create the faculty account.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(acc) {
    if (acc.role !== 'Faculty' || togglingId) return;
    setTogglingId(acc.uid);
    setNotice('');
    const nextState = !acc.isActive;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', acc.uid), {
        role: 'Faculty',
        isActive: nextState,
      });
      batch.set(doc(collection(db, 'activityLog')), {
        actorId: user.uid,
        actorRole: 'Administrator',
        action: nextState ? 'EnableFaculty' : 'DisableFaculty',
        targetType: 'User',
        targetId: acc.uid,
        timestamp: serverTimestamp(),
        details: acc.email ?? '',
      });
      await batch.commit();
      setNotice(`${acc.fullName} is now ${nextState ? 'Active' : 'Disabled'}.`);
    } catch (err) {
      setFormError(err.message || 'Could not update account status.');
    } finally {
      setTogglingId('');
    }
  }

  const list = accounts ?? [];
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = list.filter((a) => {
    if (!tokens.length) return true;
    const hay = `${a.fullName ?? ''} ${a.email ?? ''} ${a.role ?? ''} ${a.isActive ? 'active' : 'disabled'}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm p-6 sm:p-8">
        <h1 className="page-title">Faculty Accounts</h1>
        <p className="page-sub !mb-0">Only the Administrator creates, disables, or re-enables Faculty accounts.</p>
      </section>

      {notice && (
        <div
          className="bg-[var(--wc-green-bg)] border border-[var(--wc-green-border)] text-[var(--wc-green-ink)] rounded-2xl px-4 py-3 text-sm font-medium flex items-center justify-between"
          role="status"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Create New Faculty Account Card */}
      <section className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm p-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--wc-maroon-text)] mb-4">
          Create Faculty Account
        </h2>
        <form onSubmit={addFaculty} className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label htmlFor="fac-name" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Full name
            </label>
            <input
              id="fac-name"
              type="text"
              className="field"
              placeholder="e.g. Prof. Maria Santos"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={100}
              required
            />
          </div>

          <div>
            <label htmlFor="fac-email" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Institutional email (Username)
            </label>
            <input
              id="fac-email"
              type="email"
              className="field"
              placeholder="faculty@institution.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="fac-pw" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Password
            </label>
            <div className="relative flex items-center">
              <input
                id="fac-pw"
                type={showPw ? 'text' : 'password'}
                className="field pr-14"
                placeholder="Min. 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                className="absolute right-2.5 text-xs font-semibold text-[var(--wc-muted)] hover:text-[var(--wc-ink)]"
              >
                {showPw ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[42px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] disabled:opacity-50 transition-colors shadow-sm"
            >
              {busy ? 'Creating…' : 'Add Faculty'}
            </button>
          </div>
        </form>

        {formError && (
          <p className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium" role="alert">
            {formError}
          </p>
        )}
      </section>

      {/* Accounts Table Card */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--wc-maroon-text)]">Accounts</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--wc-chip)] text-[var(--wc-ink)]">
              {filtered.length} {filtered.length === 1 ? 'account' : 'accounts'}
            </span>
          </div>
          <input
            type="search"
            className="field sm:max-w-xs"
            placeholder="Filter accounts…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error ? (
          <div className="bg-[var(--wc-surface)] rounded-3xl border border-red-300 p-6">
            <p className="err">Could not load accounts. Check your connection and reload.</p>
          </div>
        ) : accounts === null ? (
          <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-8 text-center text-[var(--wc-muted)]">
            Loading accounts…
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-8 text-center text-[var(--wc-muted)]">
            No matching accounts found.
          </div>
        ) : (
          <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="grid-table !mb-0 !border-0 !rounded-none">
                <thead>
                  <tr>
                    <th>Full name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>State</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((acc) => {
                    const isAdmin = acc.role === 'Administrator';
                    const active = acc.isActive !== false;
                    return (
                      <tr key={acc.uid}>
                        <td className="font-semibold">{acc.fullName || '—'}</td>
                        <td className="font-mono text-xs">{acc.email || '—'}</td>
                        <td>{acc.role}</td>
                        <td>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                              active
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : 'bg-slate-200 text-slate-800 border-slate-300'
                            }`}
                          >
                            {active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          {isAdmin ? (
                            <span className="text-xs text-[var(--wc-muted)]">Cannot be disabled</span>
                          ) : (
                            <button
                              type="button"
                              disabled={togglingId === acc.uid}
                              onClick={() => toggleActive(acc)}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 ${
                                active
                                  ? 'bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)]'
                                  : 'bg-[#7A1C2A] text-white hover:bg-[#631521]'
                              }`}
                            >
                              {togglingId === acc.uid ? 'Updating…' : active ? 'Disable' : 'Enable'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
