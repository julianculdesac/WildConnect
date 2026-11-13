import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { HOME } from '../lib/roles.js';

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
    <>
      <h1 className="page-title">Sign In</h1>
      <p className="page-sub">Faculty and the Administrator only. Students do not need an account. "(user:admin@test.local pass:Admin123!) || (user:faculty@test.local pass:Faculty123!)" </p>
      <form onSubmit={submit}>
        <table className="grid-table kv">
          <tbody>
            <tr><th scope="row"><label htmlFor="email">Institutional email</label></th><td><input id="email" className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></td></tr>
            <tr><th scope="row"><label htmlFor="password">Password</label></th><td><input id="password" className="field" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></td></tr>
            <tr><th scope="row">Status</th><td className="err" role="alert">{error}</td></tr>
          </tbody>
        </table>
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
      </form>
      <h2 className="section-title">Who signs in</h2>
      <table className="grid-table">
        <thead><tr><th>Role</th><th>Account</th><th>Sign-in</th></tr></thead>
        <tbody>
          <tr><td>Faculty</td><td>Created by the Administrator</td><td>Yes</td></tr>
          <tr><td>Administrator</td><td>One account only</td><td>Yes</td></tr>
          <tr><td>Student</td><td>None</td><td>Not needed</td></tr>
        </tbody>
      </table>
    </>
  );
}
