import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, before, test } from 'node:test';
import express from 'express';
import { registerCatalogUpsert } from '../src/server/catalogUpsert.js';
import {
  PRODUCT_DISPLAY_MODE,
  getProductDisplayMode,
  isProductPosEnabled,
  isProductWebsiteVisible
} from '../src/utils/productUtils.js';
import { posStockValueRows } from '../src/utils/stockGst.js';
import { FieldValue } from 'firebase-admin/firestore';
import { hasCostFields } from '../src/server/productCosts.js';
import { withPrivateCosts } from '../src/services/adminCosts.js';

const DELETE = FieldValue.delete();

const records = new Map([['erp_sequences/productNumber', { lastNumber: 40 }]]);
const ref = path => ({
  path,
  id: path.split('/').at(-1),
  get: async () => ({ id: path.split('/').at(-1), exists: records.has(path), data: () => records.get(path) })
});
let queue = Promise.resolve();
const db = {
  collection(name) {
    return {
      doc: id => ref(`${name}/${id}`),
      get: async () => ({
        docs: [...records]
          .filter(([path]) => path.startsWith(`${name}/`) && path.split('/').length === 2)
          .map(([path]) => ({ id: path.split('/')[1], data: () => records.get(path) }))
      })
    };
  },
  runTransaction(callback) {
    const run = queue.catch(() => {}).then(async () => {
      const writes = [];
      const result = await callback({
        get: async target => target.get(),
        set: (target, value, options) => writes.push(() => {
          const next = { ...(options?.merge ? records.get(target.path) : {}), ...value };
          // FieldValue.delete() removes the field, as Firestore does.
          for (const [key, v] of Object.entries(next)) if (v?.isEqual?.(DELETE)) delete next[key];
          records.set(target.path, next);
        }),
        create: (target, value) => writes.push(() => {
          assert.equal(records.has(target.path), false);
          records.set(target.path, value);
        }),
        delete: target => writes.push(() => records.delete(target.path))
      });
      writes.forEach(write => write());
      return result;
    });
    queue = run;
    return run;
  }
};

const app = express();
app.use(express.json());
registerCatalogUpsert(app, {
  getDb: () => db,
  requireAdminAuth: (req, res, next) => (req.get('authorization') === 'Bearer admin-fixture' ? next() : res.status(401).end())
});

const server = app.listen(0, '127.0.0.1');
let base;
let reqSeq = 0;

before(async () => {
  if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise(resolve => server.close(resolve)));

async function upsert(productId, productData, create = true) {
  reqSeq += 1;
  const response = await fetch(`${base}/api/admin/products/upsert`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer admin-fixture' },
    body: JSON.stringify({ productId, requestId: `vis-${productId}-${reqSeq}`, create, productData })
  });
  return { status: response.status, body: await response.json() };
}

test('TEST A: POS ONLY product saves with sequential SKU/number, is active in POS, and is hidden from website', async () => {
  const res = await upsert('pos-shirt-1', {
    name: 'Premium Shirt',
    slug: 'premium-shirt',
    categoryId: 'SHIRTS',
    category: 'SHIRTS',
    posColorName: 'Black',
    colors: [{ name: 'BLACK' }],
    mrp: 999,
    costPrice: 450,
    mrpIncludesTax: true,
    gstEnabled: false,
    gstPercent: 0,
    displayMode: PRODUCT_DISPLAY_MODE.POS_ONLY,
    variants: [{ id: 'black-l', color: 'BLACK', size: 'L', sku: 'AUTO-BLACK-L', stock: 12 }]
  }, true);

  assert.equal(res.status, 201, JSON.stringify(res.body));
  const saved = { id: 'pos-shirt-1', ...records.get('products/pos-shirt-1') };

  assert.equal(saved.productNumber, 41);
  assert.equal(saved.sku, 'BOG-000041');
  assert.equal(saved.barcode, 'BOG-000041-001');
  assert.equal(saved.variants[0].sku, 'BOG-000041-V001');
  assert.equal(saved.variants[0].barcode, 'BOG-000041-001');
  assert.equal(saved.salePrice, 999);
  assert.equal(saved.active, true);
  assert.equal(saved.posEnabled, true);
  assert.equal(saved.websiteVisible, false);
  assert.equal(getProductDisplayMode(saved), PRODUCT_DISPLAY_MODE.POS_ONLY);
  assert.equal(isProductPosEnabled(saved), true);
  assert.equal(isProductWebsiteVisible(saved), false);

  // Purchase rates never reach the public product document; they live in the private record.
  assert.equal(hasCostFields(saved), false, 'no purchase rate on the public product');
  const privateCost = records.get('erp_productCostPrices/pos-shirt-1');
  assert.equal(privateCost.costPrice, 450);
  const posValuation = posStockValueRows([withPrivateCosts(saved, privateCost)]);
  assert.equal(posValuation.length, 1);
  assert.equal(posValuation[0].quantity, 12);
  assert.equal(posValuation[0].unitCostPrice, 450);
});

test('TEST B: POS + WEBSITE requires website fields on backend and publishes cleanly to both channels', async () => {
  const rejected = await upsert('web-shirt-bad', {
    name: 'Web Shirt Incomplete',
    slug: 'web-shirt-incomplete',
    categoryId: 'SHIRTS',
    mrp: 1499,
    salePrice: 999,
    costPrice: 600,
    displayMode: PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
    images: [],
    variants: [{ size: 'M', color: 'BLUE', stock: 5, price: 999, sku: 'AUTO-BLUE-M' }]
  }, true);
  assert.equal(rejected.status, 422);
  assert.match(rejected.body.error, /Product Images/i);

  const ok = await upsert('web-shirt-1', {
    name: 'Linen Summer Shirt',
    slug: 'linen-summer-shirt',
    categoryId: 'SHIRTS',
    category: 'SHIRTS',
    shortDescription: 'Breathable linen shirt.',
    mrp: 1999,
    salePrice: 1299,
    costPrice: 650,
    mrpIncludesTax: true,
    displayMode: PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
    images: [{ url: 'https://ik.imagekit.io/demo/linen.jpg', isPrimary: true }],
    thumbnailUrl: 'https://ik.imagekit.io/demo/linen.jpg',
    variants: [{ id: 'blue-m', size: 'M', color: 'BLUE', stock: 8, price: 1299, sku: 'AUTO-BLUE-M' }]
  }, true);

  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const saved = { id: 'web-shirt-1', ...records.get('products/web-shirt-1') };
  assert.equal(saved.productNumber, 42);
  assert.equal(saved.sku, 'BOG-000042');
  assert.equal(isProductPosEnabled(saved), true);
  assert.equal(isProductWebsiteVisible(saved), true);
});

test('TEST C, D, F & G: Publish POS-only -> Hide -> Add size & edit name/color/price preserve SKU, number & stock', async () => {
  const before = records.get('products/pos-shirt-1');
  const productDocsBefore = [...records.keys()].filter(k => k.startsWith('products/')).length;

  // TEST C: Publish existing POS-only product on website
  const publishRes = await upsert('pos-shirt-1', {
    ...before,
    displayMode: PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
    websiteVisible: true,
    shortDescription: 'Classic tailored black shirt.',
    salePrice: 899,
    images: [{ url: 'https://ik.imagekit.io/demo/premium-black.jpg', isPrimary: true }],
    thumbnailUrl: 'https://ik.imagekit.io/demo/premium-black.jpg'
  }, false);
  assert.equal(publishRes.status, 200, JSON.stringify(publishRes.body));
  assert.equal([...records.keys()].filter(k => k.startsWith('products/')).length, productDocsBefore, 'No duplicate product record created');

  const published = { id: 'pos-shirt-1', ...records.get('products/pos-shirt-1') };
  assert.equal(published.productNumber, 41);
  assert.equal(published.sku, 'BOG-000041');
  assert.equal(published.barcode, 'BOG-000041-001');
  assert.equal(published.variants[0].sku, 'BOG-000041-V001');
  assert.equal(published.stock, 12);
  assert.equal(isProductWebsiteVisible(published), true);
  assert.equal(isProductPosEnabled(published), true);

  // TEST D & F: Hide from Website preserves POS availability, stock & SKUs
  const hideRes = await upsert('pos-shirt-1', {
    ...published,
    displayMode: PRODUCT_DISPLAY_MODE.POS_ONLY,
    websiteVisible: false
  }, false);
  assert.equal(hideRes.status, 200, JSON.stringify(hideRes.body));

  const hidden = { id: 'pos-shirt-1', ...records.get('products/pos-shirt-1') };
  assert.equal(isProductWebsiteVisible(hidden), false);
  assert.equal(isProductPosEnabled(hidden), true);
  assert.equal(hidden.stock, 12);
  assert.equal(hidden.variants[0].stock, 12);
  assert.equal(hidden.sku, 'BOG-000041');
  assert.equal(hidden.variants[0].sku, 'BOG-000041-V001');

  // TEST G: Edit name, color, purchase price, MRP and add a new size XL without regenerating existing SKUs
  const sizeAddRes = await upsert('pos-shirt-1', {
    ...hidden,
    name: 'Premium Shirt Revised',
    posColorName: 'Jet Black',
    colors: [{ name: 'JET BLACK' }],
    mrp: 1099,
    costPrice: 480,
    variants: [
      { ...hidden.variants[0], color: 'JET BLACK', costPrice: 480 },
      { id: 'jetblack-xl', color: 'JET BLACK', size: 'XL', sku: 'AUTO-JET-BLACK-XL', stock: 5, price: 899, costPrice: 480 }
    ]
  }, false);
  assert.equal(sizeAddRes.status, 200, JSON.stringify(sizeAddRes.body));

  const updated = records.get('products/pos-shirt-1');
  assert.equal(updated.productNumber, 41);
  assert.equal(updated.sku, 'BOG-000041');
  assert.equal(updated.variants.length, 2);
  assert.equal(updated.variants[0].sku, 'BOG-000041-V001');
  assert.equal(updated.variants[0].barcode, 'BOG-000041-001');
  assert.equal(updated.variants[1].sku, 'BOG-000041-V002');
  assert.equal(updated.variants[1].barcode, 'BOG-000041-002');
  assert.equal(updated.stock, 17);
});

test('TEST E: Existing legacy published products remain visible on website and active in POS', () => {
  const legacyProduct = {
    id: 'legacy-kurta-1',
    name: 'Legacy Silk Kurta',
    sku: 'BOG-000010',
    active: true,
    stock: 6,
    images: ['https://ik.imagekit.io/demo/kurta.jpg']
  };
  assert.equal(isProductWebsiteVisible(legacyProduct), true);
  assert.equal(isProductPosEnabled(legacyProduct), true);
  assert.equal(getProductDisplayMode(legacyProduct), PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE);
});

test('Storefront productService queries exclude POS-only products across Shop, Arrivals, Sale, Trending, Search, Related, and Slug lookup', async () => {
  const posOnly = {
    id: 'p-pos',
    name: 'POS Hidden Tee',
    slug: 'pos-hidden-tee',
    category: 'T-SHIRTS',
    active: true,
    posEnabled: true,
    websiteVisible: false,
    displayMode: PRODUCT_DISPLAY_MODE.POS_ONLY,
    offerEnabled: true,
    isTrending: true,
    stock: 5,
    variants: [{ sku: 'BOG-000050-V001', size: 'L', color: 'BLACK', stock: 5 }]
  };
  const webPublished = {
    id: 'p-web',
    name: 'Website Visible Tee',
    slug: 'website-visible-tee',
    category: 'T-SHIRTS',
    active: true,
    posEnabled: true,
    websiteVisible: true,
    displayMode: PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
    offerEnabled: true,
    isTrending: true,
    stock: 5,
    variants: [{ sku: 'BOG-000051-V001', size: 'L', color: 'BLACK', stock: 5 }]
  };
  const legacyPublished = {
    id: 'p-legacy',
    name: 'Legacy Published Tee',
    slug: 'legacy-published-tee',
    category: 'T-SHIRTS',
    active: true,
    offerEnabled: true,
    isTrending: true,
    stock: 5,
    variants: [{ sku: 'KRT-LEGACY-L', size: 'L', color: 'WHITE', stock: 5 }]
  };
  const docs = [posOnly, webPublished, legacyPublished].map(item => ({ id: item.id, data: () => item }));

  const fixtureKey = Symbol.for('brothers.productVisibility.fixture');
  globalThis[fixtureKey] = {
    collection: (_db, name) => ({ name }),
    query: (c, ...constraints) => ({ c, constraints }),
    orderBy: () => ({}),
    limit: () => ({}),
    where: (field, op, val) => ({ field, op, val }),
    doc: (_db, _col, id) => ({ id }),
    getDoc: async target => {
      const hit = [posOnly, webPublished, legacyPublished].find(p => p.id === target.id);
      return { exists: () => Boolean(hit), id: hit?.id, data: () => hit };
    },
    getDocs: async q => {
      const whereClause = q?.constraints?.find(c => c?.field === 'slug');
      if (whereClause) {
        const matched = docs.filter(d => d.data().slug === whereClause.val);
        return { empty: matched.length === 0, docs: matched };
      }
      return { empty: docs.length === 0, docs };
    },
    onSnapshot: () => () => {}
  };

  const serviceUrl = new URL('../src/services/productService.js', import.meta.url).href;
  const firestoreUrl = `data:text/javascript,${encodeURIComponent(`
    export const { collection, query, where, orderBy, limit, getDocs, doc, getDoc, onSnapshot }
      = globalThis[Symbol.for('brothers.productVisibility.fixture')];
  `)}`;
  const configUrl = 'data:text/javascript,export const db = {};';
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.startsWith(serviceUrl) && specifier === 'firebase/firestore') {
        return { url: firestoreUrl, shortCircuit: true };
      }
      if (context.parentURL?.startsWith(serviceUrl) && specifier === '../firebase/firebaseConfig') {
        return { url: configUrl, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    }
  });
  let service;
  try {
    service = await import(`${serviceUrl}?v=${Date.now()}`);
  } finally {
    hooks.deregister();
    delete globalThis[fixtureKey];
  }

  const catalog = [posOnly, webPublished, legacyPublished];
  assert.deepEqual(service.selectShopProducts(catalog).products.map(p => p.id), ['p-web', 'p-legacy']);
  assert.deepEqual(service.selectNewArrivals(catalog, 10).map(p => p.id), ['p-web', 'p-legacy']);
  assert.deepEqual(service.selectSaleProducts(catalog, 10).map(p => p.id), ['p-web', 'p-legacy']);
  assert.deepEqual((await service.getTrendingProducts(10)).map(p => p.id), ['p-web', 'p-legacy']);
  assert.deepEqual((await service.searchProducts('Tee', 10)).map(p => p.id), ['p-web', 'p-legacy']);
  assert.deepEqual((await service.getRelatedProducts('T-SHIRTS', 'p-web', 10)).map(p => p.id), ['p-legacy']);
  assert.equal(await service.getProductBySlug('pos-hidden-tee', true), null);
  assert.equal((await service.getProductBySlug('website-visible-tee', true))?.id, 'p-web');
});

test('Multi-color POS ONLY product saves independent sizes per color with unique sequential SKUs', async () => {
  const multiColorRes = await upsert('pos-multi-color-1', {
    name: 'Classic Cotton Shirt',
    slug: 'classic-cotton-shirt',
    categoryId: 'SHIRTS',
    category: 'SHIRTS',
    colors: [{ name: 'BLACK' }, { name: 'WHITE' }],
    mrp: 1199,
    costPrice: 520,
    mrpIncludesTax: true,
    displayMode: PRODUCT_DISPLAY_MODE.POS_ONLY,
    variants: [
      { id: 'black-s', color: 'BLACK', size: 'S', sku: 'AUTO-BLACK-S', stock: 4 },
      { id: 'black-l', color: 'BLACK', size: 'L', sku: 'AUTO-BLACK-L', stock: 6 },
      { id: 'white-m', color: 'WHITE', size: 'M', sku: 'AUTO-WHITE-M', stock: 5 },
      { id: 'white-xl', color: 'WHITE', size: 'XL', sku: 'AUTO-WHITE-XL', stock: 3 }
    ]
  }, true);
  assert.equal(multiColorRes.status, 201, JSON.stringify(multiColorRes.body));
  const multiSaved = { id: 'pos-multi-color-1', ...records.get('products/pos-multi-color-1') };
  assert.equal(multiSaved.variants.length, 4);
  assert.equal(multiSaved.stock, 18);
  assert.deepEqual(
    multiSaved.variants.map(v => `${v.color}:${v.size}:${v.sku}`),
    [
      'BLACK:S:BOG-000043-V001',
      'BLACK:L:BOG-000043-V002',
      'WHITE:M:BOG-000043-V003',
      'WHITE:XL:BOG-000043-V004'
    ]
  );
  assert.equal(isProductPosEnabled(multiSaved), true);
  assert.equal(isProductWebsiteVisible(multiSaved), false);
});


