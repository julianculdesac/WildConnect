/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut as fbSignOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
const TIMEOUT_MS = 30 * 60 * 1000; // FR-04: 30 minutes of inactivity

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, profile: null, loading: true });

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        // Students and visitors are guests: an invisible anonymous session lets them submit claims.
        try { await signInAnonymously(auth); } catch { setState({ user: null, profile: null, loading: false }); }
        return;
      }
      if (user.isAnonymous) { setState({ user, profile: null, loading: false }); return; }
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        const profile = snap.exists() ? snap.data() : null;
        if (!profile || !profile.isActive) { await fbSignOut(auth); return; }
        setState({ user, profile, loading: false });
      } catch {
        await fbSignOut(auth);
      }
    });
  }, []);

  // End the session after 30 minutes without activity (SEC-03).
  useEffect(() => {
    if (!state.profile) return undefined;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(() => fbSignOut(auth), TIMEOUT_MS); };
    const events = ['mousemove', 'keydown', 'click'];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [state.profile]);

  async function signIn(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    const profile = snap.exists() ? snap.data() : null;
    if (!profile) {
      await fbSignOut(auth);
      throw Object.assign(new Error('no profile'), { code: 'auth/invalid-credential' }); // same error as a bad password
    }
    if (!profile.isActive) {
      await fbSignOut(auth);
      throw Object.assign(new Error('disabled'), { code: 'account-disabled' });
    }
    setState({ user: cred.user, profile, loading: false });
    return profile.role;
  }

  const value = { ...state, role: state.profile?.role ?? null, signIn, signOut: () => fbSignOut(auth) };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
