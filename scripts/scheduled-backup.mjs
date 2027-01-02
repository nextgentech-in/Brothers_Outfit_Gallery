#!/usr/bin/env node
// Every-other-day backup of the shared Firestore database (website + POS), for a
// scheduled task. Safe to run as often as you like: it backs up only when the newest
// verified backup is older than --min-hours (default 46, so a task that checks daily
// and at sign-in produces one backup every second day, and catches up after the PC
// was off). Each new backup is verified (SHA-256 and document count) before it counts.
//
//   node --env-file=.env scripts/scheduled-backup.mjs [--dir backups] [--min-hours 46]
//        [--keep-days 30] [--keep-min 3] [--force]
//
// Read-only on the database. Backups older than --keep-days (default 30) are deleted, but
// only after the newest backup has passed verification, and the --keep-min newest backups
// are always kept whatever their age. A line per run (no secrets, no store data) goes to
// <dir>/backup-log.txt. Exit code 1 means the backup failed and needs attention.
import { appendFile, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { backupDatabase, connect, verifyBackup } from './firestore-backup.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const dir = path.resolve(option('dir', 'backups'));
const minHours = Number(option('min-hours', 46));
const keepDays = Number(option('keep-days', 30));
const keepMin = Number(option('keep-min', 3));
const force = args.includes('--force');
const logFile = path.join(dir, 'backup-log.txt');

async function log(message) {
  const line = `${new Date().toISOString()}  ${message}`;
  console.log(line);
  await mkdir(dir, { recursive: true });
  await appendFile(logFile, line + '\n');
}

/** Newest backup that passes verification, by its createdAt time. A damaged or unfinished one never counts. */
async function newestBackup() {
  const names = await readdir(dir).catch(() => []);
  const found = [];
  for (const name of names.filter(n => n.startsWith('firestore-'))) {
    try {
      const manifest = JSON.parse(await readFile(path.join(dir, name, 'manifest.json'), 'utf8'));
      const at = Date.parse(manifest.createdAt);
      if (manifest.finishedAt && Number.isFinite(at)) found.push({ name, at });
    } catch { /* an unfinished or foreign folder is not a backup */ }
  }
  for (const candidate of found.sort((a, b) => b.at - a.at)) {
    try { await verifyBackup(path.join(dir, candidate.name)); return candidate; } catch { /* look at the next older one */ }
  }
  return null;
}

/**
 * Delete backups older than --keep-days, but only after a backup of today's data has been
 * verified, and never below --keep-min verified backups. Only folders this tool wrote
 * (firestore-<project>-<time> with a manifest) are ever removed.
 */
async function pruneOld() {
  const names = await readdir(dir).catch(() => []);
  const backups = [];
  for (const name of names.filter(n => /^firestore-[\w-]+-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/.test(n))) {
    try {
      const manifest = JSON.parse(await readFile(path.join(dir, name, 'manifest.json'), 'utf8'));
      const at = Date.parse(manifest.createdAt);
      if (Number.isFinite(at)) backups.push({ name, at });
    } catch { /* not a finished backup: leave it for a person to look at */ }
  }
  backups.sort((a, b) => b.at - a.at);
  const cutoff = Date.now() - keepDays * 86_400_000;
  const removable = backups.slice(keepMin).filter(backup => backup.at < cutoff);
  for (const backup of removable) {
    await rm(path.join(dir, backup.name), { recursive: true, force: false });
    await log(`deleted old backup ${backup.name} (older than ${keepDays} days)`);
  }
}

try {
  if (!Number.isFinite(minHours) || minHours < 0) throw new Error('--min-hours must be a number of hours.');
  if (!Number.isFinite(keepDays) || keepDays < 7) throw new Error('--keep-days must be at least 7.');
  if (!Number.isInteger(keepMin) || keepMin < 1) throw new Error('--keep-min must be at least 1.');
  const newest = await newestBackup();
  const ageHours = newest ? (Date.now() - newest.at) / 3_600_000 : Infinity;
  if (!force && ageHours < minHours) {
    await log(`skipped: newest backup ${newest.name} is ${ageHours.toFixed(1)} h old (next after ${minHours} h)`);
  } else {
    const { db, projectId } = connect();
    const { directory } = await backupDatabase(db, { projectId, outDir: dir, log: () => {} });
    const check = await verifyBackup(directory);
    await log(`ok: ${path.basename(directory)} verified, ${check.documents} documents`);
  }
  // Reached only when the newest backup is verified (fresh or skipped because a recent one passed).
  await pruneOld();
} catch (error) {
  process.exitCode = 1;
  await log(`FAILED: ${error.message}`).catch(() => console.error(error.message));
}
