import { createContext, useContext, useEffect, useState } from 'react';
import { auth } from '../firebase/firebaseAuth';
import { getBackendUrl } from '../utils/apiConfig';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  RecaptchaVerifier,
  signInWithPhoneNumber
} from 'firebase/auth';

const AuthContext = createContext();

let phoneRecaptchaVerifier = null;

const toIndianE164 = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new Error('Enter a valid 10-digit Indian mobile number.');
  }
  return `+91${digits}`;
};

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fetch or create profile logic asynchronously
  const fetchUserProfile = async (uid, authUser) => {
    try {
      const [{ doc, getDoc, setDoc, serverTimestamp }, { db }] = await Promise.all([
        import('firebase/firestore'),
        import('../firebase/firebaseConfig')
      ]);
      const docRef = doc(db, 'users', uid);
      const docSnap = await getDoc(docRef);
      let isAdmin = false;
      const effectiveEmail = authUser?.email || auth.currentUser?.email || '';

      const adminEmails = [
        import.meta.env.VITE_ADMIN_EMAIL,
        'setupatel01@gmail.com',
        'setupatel441@gmail.com'
      ].filter(Boolean).map(email => email.toLowerCase());

      // Only a verified sign-in email counts; the server and Firestore rules
      // apply the same check before allowing any admin action.
      const emailVerified = Boolean(authUser?.emailVerified ?? auth.currentUser?.emailVerified);
      if (effectiveEmail && emailVerified && adminEmails.includes(effectiveEmail.toLowerCase())) {
        isAdmin = true;
      }

      // The server evaluates phone-based admin access after token verification.
      // This keeps the phone allowlist out of the browser and user profiles.
      if (!isAdmin && authUser) {
        try {
          const token = await authUser.getIdToken();
          const response = await fetch(`${getBackendUrl()}/api/auth/admin-status`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          const status = await response.json().catch(() => ({}));
          isAdmin = response.ok && status.isAdmin === true;
        } catch {
          // Deny admin UI access while the trusted role service is unavailable.
        }
      }

      try {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (adminSnap.exists() && adminSnap.data().role === 'admin') {
          isAdmin = true;
        }
      } catch (e) {
        console.warn("Admin doc check skipped:", e.message);
      }

      if (docSnap.exists()) {
        const data = docSnap.data();
        // A phone sign-in is SMS-verified; use it when the saved number is
        // missing or incomplete (e.g. just "+"), and store it on the profile.
        const signInPhone = authUser?.phoneNumber || auth.currentUser?.phoneNumber || '';
        const savedDigits = String(data.phone || '').replace(/\D/g, '');
        if (signInPhone && savedDigits.length < 10) {
          data.phone = signInPhone;
          setDoc(docRef, { phone: signInPhone }, { merge: true })
            .catch(e => console.warn('Could not save sign-in phone to profile:', e.message));
        }
        // The profile document is user-editable, so its email never grants admin.
        setUserProfile({ id: docSnap.id, ...data, isAdmin });
      } else {
        // Auto-create a basic profile for newly authenticated users.
        const newProfile = {
          fullName: authUser?.displayName || auth.currentUser?.displayName || effectiveEmail.split('@')[0] || 'User',
          email: effectiveEmail,
          phone: authUser?.phoneNumber || auth.currentUser?.phoneNumber || '',
          birthdate: '',
          age: '',
          address: { line1: '', city: '', state: '', pincode: '' },
          provider: authUser?.providerData?.[0]?.providerId || 'phone',
          createdAt: serverTimestamp()
        };

        try {
          await setDoc(docRef, newProfile, { merge: true });
        } catch (e) {
          console.error("Error creating default profile doc:", e);
        }

        setUserProfile({ id: uid, ...newProfile, isAdmin });
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
    }
  };

  function requireConfiguredAuth() {
    if (!auth) {
      throw new Error('Firebase Auth is not configured. Set VITE_FIREBASE_API_KEY in .env to enable sign-in.');
    }
    return auth;
  }

  function signup(email, password) {
    return createUserWithEmailAndPassword(requireConfiguredAuth(), email, password);
  }

  function login(email, password) {
    return signInWithEmailAndPassword(requireConfiguredAuth(), email, password);
  }

  function logout() {
    if (!auth) return Promise.resolve();
    return signOut(auth);
  }

  async function startPhoneSignIn(phone, recaptchaContainerId) {
    const activeAuth = requireConfiguredAuth();
    const phoneNumber = toIndianE164(phone);
    const container = document.getElementById(recaptchaContainerId);
    if (!container) throw new Error('Phone verification is not ready. Please try again.');

    // Clear a previous challenge before creating a new one, including after a failed attempt.
    if (phoneRecaptchaVerifier) {
      phoneRecaptchaVerifier.clear();
      phoneRecaptchaVerifier = null;
    }
    container.replaceChildren();

    phoneRecaptchaVerifier = new RecaptchaVerifier(activeAuth, recaptchaContainerId, {
      size: 'invisible'
    });

    try {
      await phoneRecaptchaVerifier.render();
      return await signInWithPhoneNumber(activeAuth, phoneNumber, phoneRecaptchaVerifier);
    } catch (error) {
      phoneRecaptchaVerifier.clear();
      phoneRecaptchaVerifier = null;
      throw error;
    }
  }

  async function verifyPhoneSignIn(confirmationResult, verificationCode) {
    if (!confirmationResult) throw new Error('Request a verification code first.');
    const code = String(verificationCode || '').trim();
    if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit verification code.');

    const result = await confirmationResult.confirm(code);
    if (result?.user) {
      setCurrentUser(result.user);
      fetchUserProfile(result.user.uid, result.user).catch(err => console.warn(err));
    }
    return result;
  }

  // Create or update a profile document in Firestore natively
  async function updateFirestoreProfile(uid, data) {
    const [{ doc, setDoc, serverTimestamp }, { db }] = await Promise.all([
      import('firebase/firestore'),
      import('../firebase/firebaseConfig')
    ]);
    const docRef = doc(db, 'users', uid);
    await setDoc(docRef, { ...data, updatedAt: serverTimestamp() }, { merge: true });
    await fetchUserProfile(uid, currentUser);
  }

  useEffect(() => {
    if (!auth) {
      setCurrentUser(null);
      setUserProfile(null);
      setLoading(false);
      return undefined;
    }

    // Safety timer: Never block rendering on blank screen for more than 1.5s
    const safetyTimer = setTimeout(() => {
      setLoading(false);
    }, 1500);

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      clearTimeout(safetyTimer);
      setCurrentUser(user);
      if (user) {
        // Fetch profile in background without blocking app render
        fetchUserProfile(user.uid, user).catch(err => console.error(err));
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });

    return () => {
      clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, []);

  const resetPassword = (email) => {
    return sendPasswordResetEmail(requireConfiguredAuth(), email);
  };

  const value = {
    currentUser,
    userProfile,
    login,
    signup,
    logout,
    startPhoneSignIn,
    verifyPhoneSignIn,
    updateFirestoreProfile,
    resetPassword
  };

  return (
    <AuthContext.Provider value={value}>
      {loading ? (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          background: '#090a0f',
          color: '#ffffff',
          fontFamily: 'Outfit, sans-serif'
        }}>
          <div style={{
            width: '36px',
            height: '36px',
            border: '3px solid rgba(255,255,255,0.1)',
            borderTopColor: '#eab308',
            borderRadius: '50%',
            animation: 'spin 0.6s linear infinite'
          }} />
          <p style={{ marginTop: '14px', fontSize: '12px', letterSpacing: '1.5px', opacity: 0.8, textTransform: 'uppercase' }}>
            Loading Brothers Outfit...
          </p>
        </div>
      ) : children}
    </AuthContext.Provider>
  );
}
