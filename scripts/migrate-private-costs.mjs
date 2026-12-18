#!/usr/bin/env node
// Moves purchase rates off the public `products` documents into the server-only
// `erp_productCostPrices/{productId}` record that the POS and website admin read.
//
//   node --env-file=.env scripts/migrate-private-costs.mjs            dry run: counts only
//   node --env-file=.env scripts/migrate-private-costs.mjs --apply    writes
//
// Nothing is lost: for each product the rates on the document are merged into the
// private record first (an existing private rate wins, as in the POS), and only then
// are the cost fields removed from the product, in one transaction per product.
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
  if (!apply) { console.log(`  would move rates for ${doc.id}`); continue; }
  await db.runTransaction(async tx => {
    const [product, cost] = await Promise.all([tx.get(productRef), tx.get(costRef)]);
    if (!product.exists || !hasCostFields(product.data())) return;
    const data = product.data();
    const legacy = extractCosts(data);
    const merged = cost.exists ? combineCosts(legacy, parseCostRecord(cost.data())) : legacy;
    const skus = (Array.isArray(data.variants) ? data.variants : []).map(v => v?.sku).filter(Boolean);
    const record = skus.length ? combineCosts(merged, { costPrice: null, variants: [] }, skus) : merged;
    if (record.costPrice !== null || record.variants.length > 0) {
      tx.set(costRef, { productId: doc.id, costPrice: record.costPrice, variants: record.variants, updatedAt: FieldValue.serverTimestamp() });
    }
    const update = { ...deleteCostFields(FieldValue) };
    if (Array.isArray(data.variants)) update.variants = stripCosts({ variants: data.variants }).variants;
    tx.update(productRef, update);
  });
  moved += 1;
  console.log(`  moved rates for ${doc.id}`);
}
console.log(apply ? `Done: ${moved} products cleaned.` : 'Dry run only. Re-run with --apply to write.');
