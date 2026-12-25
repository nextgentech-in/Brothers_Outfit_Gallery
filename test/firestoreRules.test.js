// Security-rules tests. Runs against the Firestore emulator only:
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 node --test test/firestoreRules.test.js
import test, { before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const skip = !emulator && 'FIRESTORE_EMULATOR_HOST not set';
let env;

before(async () => {
  if (!emulator) return;
  const [host, port] = emulator.split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-rules-test',
    firestore: { host, port: Number(port), rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  if (!emulator) return;
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'orders/o1'), { userId: 'alice', userEmail: 'alice@example.com', status: 'Processing', totalAmount: 999 });
    await setDoc(doc(db, 'products/p1'), { name: 'Shirt', price: 799 });
    await setDoc(doc(db, 'users/alice'), { fullName: 'Alice' });
    await setDoc(doc(db, 'reviews/r1'), { userId: 'alice', rating: 4, comment: 'Nice', status: 'approved', verifiedPurchase: true, productId: 'p1' });
    await setDoc(doc(db, 'admins/realAdminUid'), { role: 'admin' });
    await setDoc(doc(db, 'erp_customerProfiles/c1'), { phone: '9876543210' });
  });
});

const as = (uid, token = {}) => env.authenticatedContext(uid, token).firestore();
const anon = () => env.unauthenticatedContext().firestore();

test('unverified admin email gets no admin access', { skip }, async () => {
  const attacker = as('mallory', { email: 'setupatel01@gmail.com', email_verified: false });
  await assertFails(setDoc(doc(attacker, 'products/p1'), { name: 'Hacked', price: 1 }));
  await assertFails(setDoc(doc(attacker, 'admins/mallory'), { role: 'admin' }));
  await assertFails(getDoc(doc(attacker, 'orders/o1')));
});

test('verified admin email and admins/{uid} grant admin access', { skip }, async () => {
  const verified = as('owner', { email: 'setupatel01@gmail.com', email_verified: true });
  await assertSucceeds(updateDoc(doc(verified, 'products/p1'), { price: 899 }));
  const granted = as('realAdminUid', { phone_number: '+919876543210' });
  await assertSucceeds(updateDoc(doc(granted, 'products/p1'), { price: 999 }));
  await assertSucceeds(getDoc(doc(granted, 'orders/o1')));
});

test('orders: owners read, email match needs verification, cancellation is server-only', { skip }, async () => {
  await assertSucceeds(getDoc(doc(as('alice'), 'orders/o1')));
  await assertFails(getDoc(doc(as('bob', { email: 'alice@example.com', email_verified: false }), 'orders/o1')));
  await assertSucceeds(getDoc(doc(as('alice2', { email: 'alice@example.com', email_verified: true }), 'orders/o1')));
  await assertFails(getDoc(doc(anon(), 'orders/o1')));
  // Browser cancellation would skip stock restoration, so it is refused.
  await assertFails(updateDoc(doc(as('alice'), 'orders/o1'), { status: 'Cancelled' }));
  await assertFails(updateDoc(doc(as('alice'), 'orders/o1'), { totalAmount: 1 }));
  await assertSucceeds(updateDoc(doc(as('alice'), 'orders/o1'), { hasExchangeRequest: true, latestExchangeId: 'EXC-1', latestExchangeStatus: 'PENDING_ADMIN_REVIEW' }));
  await assertFails(setDoc(doc(as('alice'), 'orders/o2'), { userId: 'alice', totalAmount: 1 }));
});

test('profiles cannot self-escalate', { skip }, async () => {
  await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { fullName: 'Alice B' }));
  await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { isAdmin: true }));
  await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { role: 'admin' }));
  await assertFails(getDoc(doc(as('bob'), 'users/alice')));
  await assertFails(setDoc(doc(as('bob'), 'users/bob'), { roles: ['admin'] }));
});

test('reviews: authors edit text only, never moderation fields', { skip }, async () => {
  await assertSucceeds(getDoc(doc(anon(), 'reviews/r1')));
  await assertSucceeds(updateDoc(doc(as('alice'), 'reviews/r1'), { comment: 'Great', rating: 5 }));
  await assertFails(updateDoc(doc(as('alice'), 'reviews/r1'), { verifiedPurchase: false, status: 'hidden' }));
  await assertFails(updateDoc(doc(as('bob'), 'reviews/r1'), { comment: 'x' }));
  await assertFails(setDoc(doc(as('bob'), 'reviews/r2'), { userId: 'bob', rating: 9, comment: 'x' }));
  await assertSucceeds(setDoc(doc(as('bob'), 'reviews/r3'), { userId: 'bob', rating: 5, comment: 'ok', productId: 'p1' }));
});

test('exchange requests must reference the requester\'s own order', { skip }, async () => {
  const request = { userId: 'alice', orderId: 'o1', status: 'PENDING_ADMIN_REVIEW' };
  await assertSucceeds(setDoc(doc(as('alice'), 'exchangeRequests/e1'), request));
  await assertFails(setDoc(doc(as('bob'), 'exchangeRequests/e2'), { ...request, userId: 'bob' }));
  await assertFails(setDoc(doc(as('alice'), 'exchangeRequests/e3'), { ...request, status: 'APPROVED' }));
});

test('server-only collections are closed to browsers', { skip }, async () => {
  await assertFails(getDoc(doc(as('alice'), 'erp_customerProfiles/c1')));
  await assertFails(setDoc(doc(as('alice'), 'stockMovements/m1'), { deltaChange: 5 }));
  await assertFails(deleteDoc(doc(as('alice'), 'products/p1')));
  await assertFails(setDoc(doc(as('alice'), 'notifications/n1'), { type: 'NEW_ORDER' }));
});
