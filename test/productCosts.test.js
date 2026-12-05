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
