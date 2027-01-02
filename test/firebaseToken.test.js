import test from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { createFirebaseTokenVerifier, isRejectedToken } from '../src/server/firebaseToken.js';

const projectId = 'demo-brothers';
const now = Math.floor(Date.now() / 1000);

async function setup() {
  const google = await generateKeyPair('RS256');
  const attacker = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(google.publicKey)), kid: 'google-key', alg: 'RS256', use: 'sig' };
  const verify = createFirebaseTokenVerifier({ projectId, keySet: createLocalJWKSet({ keys: [jwk] }) });
  const sign = (claims = {}, { key = google.privateKey, kid = 'google-key' } = {}) => new SignJWT({
    auth_time: now - 60, phone_number: '+919800000000', ...claims
  }).setProtectedHeader({ alg: 'RS256', kid })
    .setIssuer(claims.iss ?? `https://securetoken.google.com/${projectId}`)
    .setAudience(claims.aud ?? projectId)
    .setSubject(claims.sub ?? 'user-123')
    .setIssuedAt(now - 60)
    .setExpirationTime(claims.exp ?? now + 3600)
    .sign(key);
  return { verify, sign, attacker };
}

async function rejection(promise) {
  try { await promise; } catch (error) { return error; }
  assert.fail('expected the token to be rejected');
}

test('accepts a valid Firebase ID token and exposes uid and phone', async () => {
  const { verify, sign } = await setup();
  const decoded = await verify(await sign());
  assert.equal(decoded.uid, 'user-123');
  assert.equal(decoded.phone_number, '+919800000000');
});

test('quietly rejects expired, forged and malformed tokens', async () => {
  const { verify, sign, attacker } = await setup();
  const expired = await rejection(verify(await sign({ exp: now - 10 })));
  const forged = await rejection(verify(await sign({}, { key: attacker.privateKey })));
  const unknownKey = await rejection(verify(await sign({}, { key: attacker.privateKey, kid: 'other' })));
  const garbage = await rejection(verify('abc'));
  const future = await rejection(verify(await sign({ auth_time: now + 3600 })));
  for (const error of [expired, forged, unknownKey, garbage, future]) assert.equal(isRejectedToken(error), true, error.code);
});

test('a wrong project (issuer/audience) is reported as unavailable, not silently rejected', async () => {
  const { verify, sign } = await setup();
  const wrongAudience = await rejection(verify(await sign({ aud: 'other-project' })));
  const wrongIssuer = await rejection(verify(await sign({ iss: 'https://securetoken.google.com/other-project' })));
  assert.equal(isRejectedToken(wrongAudience), false);
  assert.equal(isRejectedToken(wrongIssuer), false);
});

test('refuses tokens signed with an unexpected algorithm', async () => {
  const { verify } = await setup();
  const hs = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('x')
    .setIssuer(`https://securetoken.google.com/${projectId}`).setAudience(projectId).setExpirationTime(now + 60)
    .sign(new TextEncoder().encode('a-shared-secret-that-is-long-enough!!'));
  assert.equal(isRejectedToken(await rejection(verify(hs))), true);
});
