import test from 'node:test';
import assert from 'node:assert/strict';
import { combineCosts, extractCosts, parseCostRecord } from '../src/server/productCosts.js';

test('extractCosts reads product and per-SKU variant rates from any legacy field name', () => {
  const costs = extractCosts({ purchase_price: '220', variants: [{ sku: 'A-1', costPrice: 250 }, { sku: 'A-2', costPrice: 0 }, { costPrice: 9 }] });
  assert.deepEqual(costs, { costPrice: 220, variants: [{ sku: 'A-1', costPrice: 250 }] });
});

test('combineCosts lets newer rates win and drops SKUs the product no longer has', () => {
  const base = parseCostRecord({ costPrice: 200, variants: [{ sku: 'A-1', costPrice: 200 }, { sku: 'GONE', costPrice: 1 }] });
  const merged = combineCosts(base, { costPrice: 300, variants: [{ sku: 'a-1', costPrice: 310 }] }, ['A-1', 'A-2']);
  assert.deepEqual(merged, { costPrice: 300, variants: [{ sku: 'a-1', costPrice: 310 }] });
  assert.equal(combineCosts(base, { costPrice: null, variants: [] }).costPrice, 200);
});

test('stripCosts removes every rate field from the product and its variants', async () => {
  const { stripCosts, hasCostFields } = await import('../src/server/productCosts.js');
  const product = {
    name: 'Shirt', costPrice: 400, cost_price: 400, purchasePrice: 400, purchase_price: 400,
    variants: [{ sku: 'A', size: 'M', costPrice: 410, purchase_price: 410 }, { sku: 'B', size: 'L' }]
  };
  assert.equal(hasCostFields(product), true);
  const clean = stripCosts(product);
  assert.equal(hasCostFields(clean), false);
  assert.deepEqual(clean.variants, [{ sku: 'A', size: 'M' }, { sku: 'B', size: 'L' }]);
  assert.equal(clean.name, 'Shirt');
  assert.equal(product.costPrice, 400, 'input is not mutated');
  assert.equal(hasCostFields({ name: 'x', variants: [{ sku: 'A' }] }), false);
});

test('legacy document rates fold into the private record without losing a newer private rate', async () => {
  const { combineCosts, extractCosts } = await import('../src/server/productCosts.js');
  const legacy = extractCosts({ costPrice: 300, variants: [{ sku: 'A', cost_price: 310 }, { sku: 'B', purchasePrice: 320 }] });
  const merged = combineCosts(legacy, { costPrice: 350, variants: [{ sku: 'A', costPrice: 360 }] }, ['A', 'B']);
  assert.equal(merged.costPrice, 350);
  assert.deepEqual(merged.variants.map(v => [v.sku, v.costPrice]).sort(), [['A', 360], ['B', 320]]);
});
