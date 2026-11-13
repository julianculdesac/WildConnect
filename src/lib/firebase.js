import { initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, browserSessionPersistence, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';

const e = import.meta.env;
const useEmulators = e.VITE_USE_EMULATORS === 'true';

const app = initializeApp({
  apiKey: e.VITE_FIREBASE_API_KEY,
  authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: e.VITE_FIREBASE_PROJECT_ID || 'wildlocate-dev',
  storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET,
  appId: e.VITE_FIREBASE_APP_ID,
});

// In emulator mode the login lasts only until the window closes, so a stale session
// from a previous emulator run can never break the app.
export const auth = useEmulators ? initializeAuth(app, { persistence: browserSessionPersistence }) : getAuth(app);
export const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
export const storage = getStorage(app);

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099');
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}