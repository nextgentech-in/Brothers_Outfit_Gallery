#!/usr/bin/env node
// Grants website admin access through admins/{uid} (role: "admin"), which the
// server and Firestore rules both honour. Run this BEFORE deploying the rules
// that require a verified email, so admins who sign in with an unverified
// email/password account or by phone keep their access.
//
//   node scripts/grant-admin-roles.mjs                 # dry run: shows what would be granted
//   node scripts/grant-admin-roles.mjs --apply         # creates missing admins/{uid} documents
//   node scripts/grant-admin-roles.mjs --apply --include-unverified
//
// It only CREATES missing admins/{uid} documents. It never edits or deletes
// any document. Accounts whose email is unverified are skipped unless you pass
// --include-unverified after confirming (from the details printed) that the
// account really belongs to the admin: anyone can register an unverified
// email/password account with someone else's address.
import { getAuth } from 'firebase-admin/auth';
import { getApps } from 'firebase-admin/app';
import { FieldValue } from 'firebase-admin/firestore';
import { connect } from './firestore-backup.mjs';

const apply = process.argv.includes('--apply');
const includeUnverified = process.argv.includes('--include-unverified');
const emails = [...new Set(['setupatel01@gmail.com', 'setupatel441@gmail.com', process.env.VITE_ADMIN_EMAIL,
  ...(process.env.ADMIN_EMAILS || '').split(',')].map(value => String(value || '').trim().toLowerCase()).filter(Boolean))];
const phones = [...new Set((process.env.ADMIN_PHONE_NUMBERS || '').split(',')
  .map(value => String(value).replace(/\D/g, '').slice(-10)).filter(value => /^[6-9]\d{9}$/.test(value)))];

const { db } = connect({ project: process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID });
const auth = getAuth(getApps().find(app => app.name === 'firestore-backup'));

const lookups = [
  ...emails.map(email => ({ label: email, find: () => auth.getUserByEmail(email) })),
  ...phones.map(phone => ({ label: `+91${phone}`, find: () => auth.getUserByPhoneNumber(`+91${phone}`) }))
];

for (const { label, find } of lookups) {
  let user;
  try { user = await find(); } catch (error) {
    console.log(`- ${label}: no Firebase account (${error.code || error.message}); nothing to grant.`);
    continue;
  }
  const viaPhone = label.startsWith('+');
  const verified = viaPhone || user.emailVerified;
  const details = `uid ${user.uid}, providers ${user.providerData.map(p => p.providerId).join('/') || 'none'}, created ${user.metadata.creationTime}, last sign-in ${user.metadata.lastSignInTime || 'never'}`;
  if (!verified && !includeUnverified) {
    console.log(`- ${label}: SKIPPED, email not verified (${details}). Check this is really the admin's account, then re-run with --include-unverified.`);
    continue;
  }
  const ref = db.collection('admins').doc(user.uid);
  const existing = await ref.get();
  if (existing.exists) {
    console.log(`- ${label}: already has admins/${user.uid} (role ${existing.get('role')}); left unchanged.`);
    continue;
  }
  if (!apply) {
    console.log(`- ${label}: WOULD grant admins/${user.uid} (${details}).`);
    continue;
  }
  await ref.create({ role: 'admin', grantedFor: label, grantedAt: FieldValue.serverTimestamp(), grantedBy: 'scripts/grant-admin-roles.mjs' });
  console.log(`- ${label}: granted admins/${user.uid}.`);
}
if (!apply) console.log('\nDry run only. Re-run with --apply to create the documents listed above.');
