/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut as fbSignOut } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
const TIMEOUT_MS = 30 * 60 * 1000; // FR-04: 30 minutes of inactivity
const MODE_MIN_MS = 650; // the mode-switch overlay is always visible at least this long, so it never just flashes
const MODE_MAX_MS = 8000; // ...and is never left on screen longer than this, whatever happens to the network

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, profile: null, loading: true });
  // Mode switch (Student <-> Faculty / Administrator): drives the loading overlay. null when nothing is switching.
  const [switching, setSwitching] = useState(null); // { to: 'Student' | 'Faculty' | 'Administrator' }
  const [seen, setSeen] = useState({ ready: false, role: null });
  const shownAt = useRef(0);
  const signingIn = useRef(false);

  const role = state.profile?.role ?? null;

  // Whenever the signed-in role changes after the first load (staff signs in, signs out, session times out) the
  // overlay starts in the same render, so the new view is never visible before it. The very first load is not a switch.
  if (!state.loading && (!seen.ready || seen.role !== role)) {
    setSeen({ ready: true, role });
    if (seen.ready) {
      const to = role ?? 'Student';
      setSwitching((s) => (s && s.to === to ? s : { to }));
    }
  }

  useEffect(() => {
    let unsubProfile = null;
    const clearProfileSub = () => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      clearProfileSub();
      if (!user) {
        // Students and visitors are guests: an invisible anonymous session lets them submit claims.
        try { await signInAnonymously(auth); } catch { setState({ user: null, profile: null, loading: false }); }
        return;
      }
      if (user.isAnonymous) {
        setState({ user, profile: null, loading: false });
        return;
      }

      // Live listener so disabling an active Faculty account ends their session immediately (FR-03).
      unsubProfile = onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => {
          const profile = snap.exists() ? snap.data() : null;
          if (!profile || !profile.isActive) {
            if (!signingIn.current) {
              fbSignOut(auth).catch(() => {});
            }
            return;
          }
          setState({ user, profile, loading: false });
        },
        () => {
          if (!signingIn.current) {
            fbSignOut(auth).catch(() => {});
          }
        }
      );
    });

    return () => {
      clearProfileSub();
      unsubAuth();
    };
  }, []);

  // Hide the overlay once the new mode is in place, but not before MODE_MIN_MS, and never later than MODE_MAX_MS.
  useEffect(() => {
    if (!switching) {
      shownAt.current = 0;
      return undefined;
    }
    if (!shownAt.current) shownAt.current = Date.now();
    const target = switching.to === 'Student' ? null : switching.to;
    const reached = !state.loading && role === target;
    const elapsed = Date.now() - shownAt.current;
    const wait = Math.max(0, (reached ? MODE_MIN_MS : MODE_MAX_MS) - elapsed);
    const timer = setTimeout(() => setSwitching(null), wait);
    return () => clearTimeout(timer);
  }, [switching, role, state.loading]);

  // Shows the overlay straight away (before Firebase answers), then signs out. Used by the Sign out button and the idle timer.
  const signOut = useCallback(async () => {
    setSwitching((s) => (s && s.to === 'Student' ? s : { to: 'Student' }));
    try {
      await fbSignOut(auth);
    } catch {
      setSwitching(null);
    }
  }, []);

  // End the session after 30 minutes without activity (SEC-03).
  useEffect(() => {
    if (!state.profile) return undefined;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(signOut, TIMEOUT_MS); };
    const events = ['mousemove', 'keydown', 'click'];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [state.profile, signOut]);

  async function signIn(email, password) {
    signingIn.current = true;
    try {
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
    } finally {
      signingIn.current = false;
    }
  }

  const value = { ...state, role, switching: switching?.to ?? null, signIn, signOut };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}