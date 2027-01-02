#!/usr/bin/env node
// Moves purchase rates off the public `products` documents into the server-only
// `erp_productCostPrices/{productId}` record that the POS and website admin read.
//
//   node --env-file=.env scripts/migrate-private-costs.mjs            dry run: counts only
//   node --env-file=.env scripts/migrate-private-costs.mjs --apply    writes
//
// Nothing is lost: for each product the rates on the document are merged into the
// private record first (an existing private rate wins, as in the POS; other fields and
// rates for older SKUs are kept), and only then are the cost fields removed from the
// product, in one transaction per product.
// Take a backup first: npm run backup:db
// Rate values are never printed.
import { FieldValue } from 'firebase-admin/firestore';
import { connect } from './firestore-backup.mjs';
import { COST_COLLECTION, combineCosts, deleteCostFields, extractCosts, hasCostFields, parseCostRecord, stripCosts } from '../src/server/productCosts.js';

const apply = process.argv.includes('--apply');
const { db, projectId } = connect();
const products = await db.collection('products').get();
const affected = products.docs.filter(doc => hasCostFields(doc.data()));
console.log(`Project ${projectId}: ${products.size} products, ${affected.length} carry cost fields on the public document.`);

let moved = 0;
for (const doc of affected) {
  const productRef = doc.ref;
  const costRef = db.collection(COST_COLLECTION).doc(doc.id);
  if (!apply) {
    const legacy = extractCosts(doc.data());
    const existing = parseCostRecord((await costRef.get()).data());
    const usable = legacy.costPrice !== null || legacy.variants.length > 0;
    const covered = (legacy.costPrice === null || existing.costPrice !== null) &&
      legacy.variants.every(v => existing.variants.some(e => e.sku.toLowerCase() === v.sku.toLowerCase()));
    const note = !usable ? 'no usable rate on the product (empty or 0): fields removed only'
      : covered ? 'private record already has these rates: fields removed only'
      : existing.costPrice !== null || existing.variants.length ? 'adds missing rates to the private record'
      : 'creates the private record';
    console.log(`  ${doc.id}: ${note}`);
    continue;
  }
  await db.runTransaction(async tx => {
    const [product, cost] = await Promise.all([tx.get(productRef), tx.get(costRef)]);
    if (!product.exists || !hasCostFields(product.data())) return;
    const data = product.data();
    const legacy = extractCosts(data);
    const merged = cost.exists ? combineCosts(legacy, parseCostRecord(cost.data())) : legacy;
    if (merged.costPrice !== null || merged.variants.length > 0) {
      tx.set(costRef, { productId: doc.id, costPrice: merged.costPrice, variants: merged.variants, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }
    const update = { ...deleteCostFields(FieldValue) };
    if (Array.isArray(data.variants)) update.variants = stripCosts({ variants: data.variants }).variants;
    tx.update(productRef, update);
  });
  moved += 1;
  console.log(`  moved rates for ${doc.id}`);
}
console.log(apply ? `Done: ${moved} products cleaned.` : 'Dry run only. Re-run with --apply to write.');
