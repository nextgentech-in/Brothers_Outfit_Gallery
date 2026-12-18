# Production runbook: backup, rules, indexes

The website and the POS share one Firestore database. Do these steps in
order. Nothing here deletes or edits existing documents.

## 1. Back up the whole database first

Run on a machine that has the server-only Firebase Admin credentials in `.env`
(`FIREBASE_SERVICE_ACCOUNT_JSON`, or `FIREBASE_CLIENT_EMAIL` +
`FIREBASE_PRIVATE_KEY` + `FIREBASE_ADMIN_PROJECT_ID`):

```bash
npm run backup:db                        # read-only; writes backups/firestore-<project>-<time>/
npm run backup:verify -- backups/firestore-<project>-<time>
```

The backup reads every collection and sub-collection at one point in time and
keeps every value type exactly (timestamps, large integers, references, bytes).
`manifest.json` lists the document count per collection and a SHA-256 of the
data. Copy the folder somewhere off this machine; it contains customer data.

Restoring is never automatic. A restore is a dry run unless you add `--apply`,
and it never overwrites a document that exists:

```bash
node scripts/firestore-backup.mjs restore <backup-dir> --project <id>                   # dry run
node scripts/firestore-backup.mjs restore <backup-dir> --project <id> --apply           # recreate missing docs only
```

## 2. Keep admin access before the new rules go live

The new rules grant admin access to an email only once Firebase has verified
it. Admins who sign in by phone or with an unverified email need an
`admins/{uid}` document:

```bash
node scripts/grant-admin-roles.mjs           # dry run: lists who would be granted
node scripts/grant-admin-roles.mjs --apply   # creates the missing admins/{uid} documents only
```

Accounts whose email is unverified are skipped unless you check the printed
details and add `--include-unverified`.

## 3. Deploy the rules and indexes

```bash
npx firebase-tools firestore:indexes --project brothersoutfitgallary > existing-indexes.json   # keep a copy
npx firebase-tools deploy --only firestore:indexes --project brothersoutfitgallary
npx firebase-tools deploy --only firestore:rules --project brothersoutfitgallary
```

If the CLI asks whether to delete indexes that exist in the console but not
in `firestore.indexes.json`, answer **No**, and never pass `--force`. Wait
until the console shows every new index as *Enabled* before relying on the
POS customer and supplier statements.

## 4. Environment variables

Website (Vercel):

- `ADMIN_EMAILS`: optional extra admin emails, verified emails only.
- `ADMIN_SECRET`: optional, at least 24 random characters, server-to-server only.
- `ALLOW_DEV_OTP` and `ALLOW_INSECURE_ADMIN_HEADER`: leave unset in production.
- `DELHIVERY_WEBHOOK_SECRET`: required for the Delhivery webhook in production.

POS (Vercel):

- `ADMIN_PIN`, plus trusted devices: the hosted POS asks for the PIN again.
- `POS_OPEN_ACCESS=true` restores the no-login mode, in which anyone with the
  URL acts as the owner. Use it only as a temporary fallback.

## 5. Tests

```bash
npm test                 # unit tests; emulator suites are skipped
npm run test:emulator    # everything, against local Firebase emulators (demo project only)
```
