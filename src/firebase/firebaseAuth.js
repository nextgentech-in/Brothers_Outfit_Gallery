import { getAuth } from 'firebase/auth';
import { app, hasFirebaseApiKey } from './firebaseApp';

let authInstance = null;
if (hasFirebaseApiKey) {
  try {
    authInstance = getAuth(app);
  } catch (err) {
    console.warn('Firebase Auth initialization failed:', err?.message || err);
  }
} else {
  console.warn('VITE_FIREBASE_API_KEY is not set; Firebase Auth is disabled in this local environment.');
}

export const auth = authInstance;
