import { createRemoteJWKSet, jwtVerify } from 'jose';

// Google's public keys for Firebase Auth ID tokens.
export const FIREBASE_JWKS_URL = new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');

// Verifies Firebase ID tokens the way the Admin SDK does: RS256 signature by a
// Google securetoken key, expiry, issuer, audience, subject and auth_time.
// firebase-admin/auth is not used because it loads jwks-rsa, which require()s
// the ESM-only jose package and crashes on Vercel's runtime.
export function createFirebaseTokenVerifier({ projectId, keySet = null }) {
  if (!projectId) throw new Error('A Firebase project ID is required to verify ID tokens.');
  let keys = keySet;
  return async function verifyFirebaseIdToken(idToken) {
    keys ??= createRemoteJWKSet(FIREBASE_JWKS_URL);
    const { payload } = await jwtVerify(idToken, keys, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId
    });
    if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
      throw Object.assign(new Error('Token has no valid subject.'), { code: 'ERR_JWT_CLAIM_VALIDATION_FAILED', claim: 'sub' });
    }
    if (Number(payload.auth_time) > Date.now() / 1000 + 300) {
      throw Object.assign(new Error('Token auth_time is in the future.'), { code: 'ERR_JWT_CLAIM_VALIDATION_FAILED', claim: 'auth_time' });
    }
    return { ...payload, uid: payload.sub };
  };
}

// An expired, malformed or forged token is an ordinary rejection, not a fault.
// An issuer/audience mismatch could instead mean a misconfigured project ID, so
// callers should treat that (and key-fetch failures) as "verification unavailable".
const REJECTED_TOKEN_CODES = new Set(['ERR_JWT_EXPIRED', 'ERR_JWT_INVALID', 'ERR_JWS_INVALID',
  'ERR_JWS_SIGNATURE_VERIFICATION_FAILED', 'ERR_JWKS_NO_MATCHING_KEY', 'ERR_JOSE_ALG_NOT_ALLOWED', 'ERR_JOSE_NOT_SUPPORTED']);
export function isRejectedToken(error) {
  const code = String(error?.code || '');
  if (REJECTED_TOKEN_CODES.has(code) || code.startsWith('auth/')) return true;
  return code === 'ERR_JWT_CLAIM_VALIDATION_FAILED' && !['iss', 'aud'].includes(error?.claim);
}
