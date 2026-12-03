// Runs against the Firestore emulator only (never a live project):
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 node --test test/firestoreBackup.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, GeoPoint } from 'firebase-admin/firestore';
import { backupDatabase, verifyBackup, restoreBackup, encodeValue, decodeValue, collectionKey } from '../scripts/firestore-backup.mjs';

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const clearProject = async project => {
  await fetch(`http://${emulator}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: 'DELETE' });
};
const dbFor = project => {
  const db = getFirestore(initializeApp({ projectId: project }, `backup-test-${project}`));
  db.settings({ useBigInt: true });
  return db;
};
const dump = async db => {
  const out = {};
  const walk = async collection => {
    for (const ref of await collection.listDocuments()) {
      const snap = await ref.get();
      if (snap.exists) out[ref.path] = encodeValue(snap.data());
      for (const sub of await ref.listCollections()) await walk(sub);
    }
  };
  for (const collection of await db.listCollections()) await walk(collection);
  return out;
};

test('encoding round-trips every Firestore value type', () => {
  const fakeDb = { doc: p => ({ path: p }) };
  const sample = { big: 9007199254740993n, dbl: 1.5, neg0: -0, inf: Infinity, nan: NaN, nested: { __fs: 'not-a-tag', list: [1n, 'x'] } };
  const round = decodeValue(JSON.parse(JSON.stringify(encodeValue(sample))), fakeDb);
  assert.equal(round.big, 9007199254740993n);
  assert.ok(Object.is(round.neg0, -0));
  assert.equal(round.inf, Infinity);
  assert.ok(Number.isNaN(round.nan));
  assert.deepEqual(round.nested, { __fs: 'not-a-tag', list: [1n, 'x'] });
  assert.equal(collectionKey('users/abc/orders/o1/items'), 'users/{id}/orders/{id}/items');
});

test('full backup is lossless, verifiable and restore never overwrites', { skip: !emulator && 'FIRESTORE_EMULATOR_HOST not set' }, async () => {
  const source = 'demo-backup-source', target = 'demo-backup-target';
  await clearProject(source); await clearProject(target);
  const src = dbFor(source), dst = dbFor(target);
  await src.doc('products/p1').set({ name: 'Shirt', price: 799, rating: 4.5, stock: 3n, tags: ['a', 'b'],
    createdAt: new Timestamp(1764750000, 123456789), where: new GeoPoint(23.6, 72.9), raw: Buffer.from('hi'),
    ref: src.doc('orders/o1'), variants: [{ sku: 'S-1', stock: 2 }], empty: {}, nothing: null });
  await src.doc('orders/o1').set({ total: 1599, items: [{ id: 'p1', qty: 1 }] });
  await src.doc('orders/o1/events/e1').set({ type: 'created' });
  await src.doc('orders/o1/events/e1/notes/n1').set({ text: 'deep' });
  // Sub-collection under a parent document that does not exist.
  await src.doc('ghosts/g1/children/c1').set({ ok: true });
  for (let i = 0; i < 650; i += 1) await src.collection('bulk').doc(`d${String(i).padStart(4, '0')}`).set({ i });

  const outDir = await mkdtemp(path.join(os.tmpdir(), 'fs-backup-'));
  try {
    const { directory, manifest } = await backupDatabase(src, { projectId: source, outDir, log: () => {} });
    assert.equal(manifest.documents, 655);
    assert.equal(manifest.collections['orders/{id}/events/{id}/notes'], 1);
    assert.equal(manifest.collections['ghosts/{id}/children'], 1);
    assert.equal(manifest.collections.bulk, 650);
    assert.equal((await verifyBackup(directory)).documents, 655);

    // Source data is untouched by a backup.
    const before = await dump(src);
    assert.equal(Object.keys(before).length, 655);

    // Restore into an empty project reproduces every document exactly.
    await restoreBackup(dst, directory, { mode: 'into-empty', apply: true, log: () => {} });
    assert.deepEqual(await dump(dst), before);

    // only-missing recreates a deleted document but leaves edited ones alone.
    await dst.doc('orders/o1').update({ total: 1 });
    await dst.doc('bulk/d0001').delete();
    const result = await restoreBackup(dst, directory, { mode: 'only-missing', apply: true, log: () => {} });
    assert.equal(result.created, 1);
    assert.equal((await dst.doc('orders/o1').get()).get('total'), 1n);
    assert.equal((await dst.doc('bulk/d0001').get()).get('i'), 1n);

    // into-empty refuses a non-empty target.
    await assert.rejects(restoreBackup(dst, directory, { mode: 'into-empty', apply: true, log: () => {} }), /not empty/);

    // Tampering is detected.
    const file = path.join(directory, 'documents.ndjson');
    await writeFile(file, (await readFile(file, 'utf8')).replace('"Shirt"', '"Shirk"'));
    await assert.rejects(verifyBackup(directory), /SHA-256 mismatch/);
  } finally {
    await rm(outDir, { recursive: true, force: true });
    await clearProject(source); await clearProject(target);
  }
});
