// End-to-end API test: every HTTP endpoint of server.js is called against the
// Firebase emulators (never a live project) as an anonymous visitor, a
// customer and an admin. No endpoint may answer with a server error (5xx),
// except where the response says an external service is not configured here.
//
//   firebase emulators:exec --only firestore,auth --project demo-brothers "node --test test/apiSmoke.test.js"
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const skip = (!firestoreHost || !authHost) && 'FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST are required';
// The Auth emulator signs users in to the project it was started with
// (`firebase emulators:exec` exports it as GCLOUD_PROJECT). Only demo-
// projects are used, so this suite can never reach a live database.
const PROJECT = process.env.GCLOUD_PROJECT || 'demo-brothers';
if (!PROJECT.startsWith('demo-')) throw new Error('apiSmoke.test.js only runs against a demo- emulator project.');
const POS_TOKEN = crypto.randomBytes(24).toString('hex');

let server, base, db, adminAuth, FieldValue, Timestamp;
const tokens = {};
const failures = [];
const excused = new Set();
const endpoints = new Set();
let calls = 0;

// External services intentionally have no credentials in this test, so a 502
// or 503 that says so is the correct answer, not a defect.
const NOT_CONFIGURED = /not configured|unavailable|could not|temporarily|try again|failed to|service/i;

async function call(method, path, { as, body, headers = {}, raw } = {}) {
  calls += 1;
  const init = { method, headers: { 'x-simulated-user-ip': `10.0.${calls % 250}.${(calls * 7) % 250}`, ...headers } };
  if (as === 'pos') init.headers.authorization = `Bearer ${POS_TOKEN}`;
  else if (as) init.headers.authorization = `Bearer ${tokens[as]}`;
  if (raw !== undefined) { init.body = raw; init.headers['content-type'] = 'application/json'; }
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
  const res = await fetch(base + path, init);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON bodies are checked below */ }
  const label = `${method} ${path} as ${as || 'anonymous'}`;
  endpoints.add(`${method} ${path.split('?')[0].replace(/\/(WB\w+|bad!waybill|abc123|\.\.%2F.*)$/, '/:param')}`);
  if (res.status >= 500 && !(res.status >= 502 && NOT_CONFIGURED.test(json?.error || ''))) {
    failures.push(`${label} -> ${res.status} ${text.slice(0, 200)}`);
  } else if (res.status >= 500) excused.add(`${method} ${path} -> ${res.status} ${json?.error}`);
  if (path.startsWith('/api/') && !json) failures.push(`${label} -> non-JSON response (${res.status})`);
  if (json && /at .+\.js:\d+|firestore\.googleapis|PERMISSION_DENIED|stack/i.test(JSON.stringify(json))) {
    failures.push(`${label} -> response exposes internals: ${text.slice(0, 200)}`);
  }
  return { status: res.status, json };
}

async function signIn(email, password) {
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const data = await res.json();
  assert.ok(data.idToken, `emulator sign-in failed for ${email}: ${JSON.stringify(data.error || data)}`);
  return data.idToken;
}

before(async () => {
  if (skip) return;
  Object.assign(process.env, {
    NODE_ENV: 'test', VITE_FIREBASE_PROJECT_ID: PROJECT, FIREBASE_ADMIN_PROJECT_ID: PROJECT,
    ADMIN_EMAILS: 'smoke-admin@example.com', POS_SYNC_API_TOKEN: POS_TOKEN, ALLOW_DEV_OTP: 'false'
  });
  for (const key of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'DELHIVERY_API_KEY', 'DELHIVERY_TOKEN', 'IMAGEKIT_PRIVATE_KEY',
    'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_USER', 'EMAIL_PASS', 'TWILIO_ACCOUNT_SID', 'FAST2SMS_API_KEY', 'ADMIN_SECRET',
    'FIREBASE_SERVICE_ACCOUNT_JSON', 'FIREBASE_PRIVATE_KEY', 'FIREBASE_CLIENT_EMAIL', 'VERCEL']) delete process.env[key];
  await fetch(`http://${firestoreHost}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${authHost}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });

  // The server reuses the default Firebase app when one exists, so the test
  // and the server share one emulator-backed app.
  const { initializeApp } = await import('firebase-admin/app');
  const firebaseApp = initializeApp({ projectId: PROJECT });
  ({ FieldValue, Timestamp } = await import('firebase-admin/firestore'));
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getAuth } = await import('firebase-admin/auth');
  db = getFirestore(firebaseApp);
  adminAuth = getAuth(firebaseApp);
  const { default: app } = await import('../server.js');
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;

  const users = [
    { uid: 'smoke-customer', email: 'customer@example.com', emailVerified: true },
    { uid: 'smoke-other', email: 'other@example.com', emailVerified: true },
    { uid: 'smoke-admin', email: 'smoke-admin@example.com', emailVerified: true },
    // Same address as an admin but unverified: must not get admin rights.
    { uid: 'smoke-imposter', email: 'setupatel01@gmail.com', emailVerified: false }
  ];
  for (const user of users) await adminAuth.createUser({ ...user, password: 'smoke-password-123' });
  tokens.customer = await signIn('customer@example.com', 'smoke-password-123');
  tokens.other = await signIn('other@example.com', 'smoke-password-123');
  tokens.admin = await signIn('smoke-admin@example.com', 'smoke-password-123');
  tokens.imposter = await signIn('setupatel01@gmail.com', 'smoke-password-123');

  const delivered = Timestamp.fromMillis(Date.now() - 2 * 86_400_000);
  await Promise.all([
    db.doc('products/prod-shirt-001').set({ name: 'Linen Shirt', slug: 'linen-shirt', sku: 'SHIRT-001', price: 999, salePrice: 899, stock: 10, active: true,
      variants: [{ sku: 'SHIRT-001-M', size: 'M', color: 'Blue', stock: 6, price: 899 }, { sku: 'SHIRT-001-L', size: 'L', color: 'Blue', stock: 4, price: 899 }] }),
    db.doc('coupons/SAVE10').set({ code: 'SAVE10', type: 'percentage', value: 10, active: true, minOrderValue: 0 }),
    db.doc('orders/ORD-DELIVERED-1').set({ userId: 'smoke-customer', userEmail: 'customer@example.com', status: 'Delivered', deliveredAt: delivered,
      createdAt: delivered, totalAmount: 899, waybill: 'WB12345678', items: [{ id: 'prod-shirt-001', productId: 'prod-shirt-001', name: 'Linen Shirt', size: 'M', color: 'Blue', quantity: 1, price: 899 }],
      shippingAddress: { fullName: 'Asha', phone: '9876543210', addressLine: '1 MG Road', city: 'Surat', state: 'Gujarat', pincode: '395007', email: 'customer@example.com' } }),
    db.doc('customerNotifications/n1').set({ userId: 'smoke-customer', title: 'Hello', read: false, createdAt: FieldValue.serverTimestamp() }),
    db.doc('stockMovements/m1').set({ source: 'website', productId: 'prod-shirt-001', deltaChange: -1, createdAt: FieldValue.serverTimestamp() })
  ]);
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

const address = { fullName: 'Asha Patel', phone: '9876543210', addressLine: '1 MG Road', city: 'Surat', state: 'Gujarat', pincode: '395007', email: 'customer@example.com' };
const cart = [{ id: 'prod-shirt-001', size: 'M', color: 'Blue', quantity: 2 }];

test('public endpoints answer without server errors', { skip }, async () => {
  assert.equal((await call('GET', '/api/health')).status, 200);
  assert.equal((await call('GET', '/health')).status, 200);
  assert.equal((await call('GET', '/api/does-not-exist')).status, 404);
  assert.equal((await call('POST', '/api/orders/track', { body: {} })).status, 400);
  const tracked = await call('POST', '/api/orders/track', { body: { query: 'ORD-DELIVERED-1' } });
  assert.ok([200, 404].includes(tracked.status), `track returned ${tracked.status}`);
  await call('POST', '/api/orders/track', { body: { query: '9876543210' } });
  await call('POST', '/api/orders/track', { body: { query: 'WB12345678' } });
  assert.equal((await call('POST', '/api/delhivery/pincode/check', { body: { pincode: 'abc' } })).status, 400);
  await call('POST', '/api/delhivery/pincode/check', { body: { pincode: '395007' } });
  assert.equal((await call('POST', '/api/delhivery/pincode/lookup-by-place', { body: { place: 'a' } })).status, 400);
  assert.equal((await call('GET', '/api/delhivery/track/bad!waybill')).status, 400);
  await call('GET', '/api/delhivery/track/WB12345678');
  await call('POST', '/api/delhivery/webhook', { body: { Shipment: { AWB: 'WB12345678', Status: { Status: 'In Transit' } } } });
  assert.equal((await call('POST', '/api/delhivery/webhook', { raw: '{bad json' })).status, 400);
  assert.equal((await call('POST', '/api/otp/send-otp', { body: { phone: '12' } })).status, 400);
  await call('POST', '/api/otp/send-otp', { body: { phone: '9876543210' } });
  assert.ok([400, 401, 410].includes((await call('POST', '/api/otp/verify-otp', { body: { phone: '9876543210', otp: '000000' } })).status));
  const rzp = await call('POST', '/api/create-order', { body: { amount: 899 } });
  assert.ok([400, 503].includes(rzp.status), `create-order returned ${rzp.status}`);
  assert.ok([400, 503].includes((await call('POST', '/api/verify-payment', { body: {} })).status));
});

test('signed-in endpoints refuse anonymous visitors and non-admins', { skip }, async () => {
  const customerRoutes = [['POST', '/api/orders/create'], ['POST', '/api/orders/cancel'], ['POST', '/api/exchanges/create'],
    ['GET', '/api/exchanges/my-exchanges'], ['GET', '/api/notifications/customer'], ['POST', '/api/notifications/customer/mark-read'],
    ['POST', '/api/delhivery/cancel-shipment'], ['POST', '/api/notifications/send-admin-alert'], ['GET', '/api/auth/admin-status']];
  for (const [method, path] of customerRoutes) {
    assert.equal((await call(method, path, { body: method === 'POST' ? {} : undefined })).status, 401, `${method} ${path}`);
  }
  const adminRoutes = [['POST', '/api/admin/settings'], ['POST', '/api/admin/products/upsert'], ['POST', '/api/admin/inventory/set'],
    ['GET', '/api/admin/pos/status'], ['POST', '/api/admin/pos/reconcile'], ['GET', '/api/imagekit/auth'], ['DELETE', '/api/imagekit/delete/abc123'],
    ['POST', '/api/delhivery/create-shipment'], ['GET', '/api/exchanges/admin/list'], ['POST', '/api/exchanges/admin/approve'],
    ['POST', '/api/exchanges/admin/reject'], ['POST', '/api/exchanges/admin/retry-reverse-pickup'], ['POST', '/api/exchanges/admin/update-status'],
    ['POST', '/api/admin/orders/update-status']];
  for (const [method, path] of adminRoutes) {
    const body = method === 'POST' ? {} : undefined;
    assert.equal((await call(method, path, { body })).status, 401, `${method} ${path} anonymous`);
    assert.equal((await call(method, path, { as: 'customer', body })).status, 403, `${method} ${path} customer`);
    assert.equal((await call(method, path, { as: 'imposter', body })).status, 403, `${method} ${path} unverified admin email`);
  }
  const status = await call('GET', '/api/auth/admin-status', { as: 'imposter' });
  assert.equal(status.json?.isAdmin, false);
  assert.equal((await call('GET', '/api/auth/admin-status', { as: 'admin' })).json?.isAdmin, true);
  assert.equal((await call('GET', '/api/notifications/customer', { headers: { authorization: 'Bearer not-a-token' } })).status, 401);
});

test('customer order lifecycle: create, read, idempotent retry, cancel restores stock', { skip }, async () => {
  assert.equal((await call('POST', '/api/orders/create', { as: 'customer', body: { items: cart, shippingAddress: address, paymentMethod: 'bitcoin' } })).status, 400);
  assert.equal((await call('POST', '/api/orders/create', { as: 'customer', body: { items: [], shippingAddress: address, paymentMethod: 'cod', checkout_id: 'checkout-0001' } })).status, 400);
  assert.equal((await call('POST', '/api/orders/create', { as: 'customer', body: { items: cart, shippingAddress: { fullName: 'x' }, paymentMethod: 'cod', checkout_id: 'checkout-0001' } })).status, 400);
  assert.equal((await call('POST', '/api/orders/create', { as: 'customer', body: { items: [{ id: 'nope', quantity: 1 }], shippingAddress: address, paymentMethod: 'cod', checkout_id: 'checkout-0001' } })).status, 409);
  assert.equal((await call('POST', '/api/orders/create', { as: 'customer', body: { items: cart, shippingAddress: address, paymentMethod: 'cod' } })).status, 422);
  assert.equal((await call('POST', '/api/orders/create', { as: 'customer', body: { items: [{ ...cart[0], quantity: 50 }], shippingAddress: address, paymentMethod: 'cod', checkout_id: 'checkout-0001' } })).status, 409);

  const body = { items: cart, couponCode: 'SAVE10', shippingAddress: address, paymentMethod: 'cod', checkout_id: 'checkout-smoke-0001' };
  const created = await call('POST', '/api/orders/create', { as: 'customer', body });
  assert.ok([200, 201].includes(created.status), `order create returned ${created.status} ${JSON.stringify(created.json)}`);
  const orderId = created.json.orderId || created.json.id;
  assert.ok(orderId);
  const order = (await db.doc(`orders/${orderId}`).get()).data();
  assert.equal(order.userId, 'smoke-customer');
  assert.equal(order.totalAmount > 0, true);
  const stockAfterOrder = (await db.doc('products/prod-shirt-001').get()).data().variants.find(v => v.size === 'M').stock;
  assert.equal(stockAfterOrder, 4, 'ordered units are reserved from stock');

  // Retrying the same checkout never creates a second order or double-reserves stock.
  const retry = await call('POST', '/api/orders/create', { as: 'customer', body });
  assert.ok([200, 201].includes(retry.status));
  assert.equal(retry.json.orderId || retry.json.id, orderId);
  assert.equal((await db.doc('products/prod-shirt-001').get()).data().variants.find(v => v.size === 'M').stock, 4);

  await call('POST', '/api/notifications/send-admin-alert', { as: 'customer', body: { orderId } });
  assert.equal((await call('POST', '/api/notifications/send-admin-alert', { as: 'other', body: { orderId } })).status, 403);
  assert.equal((await call('POST', '/api/orders/cancel', { as: 'other', body: { orderId } })).status, 403);
  assert.equal((await call('POST', '/api/orders/cancel', { as: 'customer', body: { orderId: 'missing-order' } })).status, 404);
  const cancelled = await call('POST', '/api/orders/cancel', { as: 'customer', body: { orderId, reason: 'Changed my mind' } });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.json));
  assert.equal((await db.doc(`orders/${orderId}`).get()).data().status, 'Cancelled');
  assert.equal((await db.doc('products/prod-shirt-001').get()).data().variants.find(v => v.size === 'M').stock, 6, 'cancellation restores stock');
  assert.equal((await call('POST', '/api/orders/cancel', { as: 'customer', body: { orderId } })).status, 409);
});

test('customer notifications, exchanges and shipment cancellation', { skip }, async () => {
  const notes = await call('GET', '/api/notifications/customer', { as: 'customer' });
  assert.equal(notes.status, 200);
  assert.equal((await call('POST', '/api/notifications/customer/mark-read', { as: 'customer', body: { notificationId: 'n1' } })).status, 200);
  assert.equal((await db.doc('customerNotifications/n1').get()).data().read, true);
  assert.equal((await call('POST', '/api/notifications/customer/mark-read', { as: 'customer', body: { notificationId: 'a/b' } })).status, 400);

  assert.equal((await call('GET', '/api/exchanges/my-exchanges', { as: 'customer' })).status, 200);
  assert.equal((await call('POST', '/api/exchanges/create', { as: 'other', body: { orderId: 'ORD-DELIVERED-1', productId: 'prod-shirt-001', requestedSize: 'L', reason: 'SIZE_ISSUE', unboxingVideoConfirmed: true } })).status, 403);
  const exchange = await call('POST', '/api/exchanges/create', { as: 'customer', body: { orderId: 'ORD-DELIVERED-1', productId: 'prod-shirt-001',
    requestedSize: 'L', requestedColor: 'Blue', reason: 'SIZE_ISSUE', customerMessage: 'Too tight', unboxingVideoConfirmed: true } });
  assert.ok(exchange.status < 500, `exchange create returned ${exchange.status}`);

  assert.equal((await call('POST', '/api/delhivery/cancel-shipment', { as: 'customer', body: { waybill: 'bad!' } })).status, 400);
  const cancelShipment = await call('POST', '/api/delhivery/cancel-shipment', { as: 'other', body: { waybill: 'WB12345678' } });
  assert.ok([403, 404].includes(cancelShipment.status), `someone else's shipment returned ${cancelShipment.status}`);
  const deliveredShipment = await call('POST', '/api/delhivery/cancel-shipment', { as: 'customer', body: { waybill: 'WB12345678' } });
  assert.equal(deliveredShipment.status, 409, 'delivered shipments cannot be cancelled by customers');
});

test('admin endpoints work for a verified admin', { skip }, async () => {
  assert.equal((await call('POST', '/api/admin/settings', { as: 'admin', body: { settings: { storeName: 'Smoke' } } })).status, 200);
  assert.equal((await call('POST', '/api/admin/settings', { as: 'admin', body: { settings: [] } })).status, 422);
  const upsert = await call('POST', '/api/admin/products/upsert', { as: 'admin', body: { productId: 'prod-trouser-001', requestId: 'req-smoke-0001', create: true,
    productData: { name: 'Chino Trouser', slug: 'chino-trouser', sku: 'TROUSER-001', price: 1299, stock: 5, variants: [{ sku: 'TROUSER-001-32', size: '32', stock: 5 }] } } });
  assert.ok([200, 201].includes(upsert.status), JSON.stringify(upsert.json));
  const dupe = await call('POST', '/api/admin/products/upsert', { as: 'admin', body: { productId: 'prod-trouser-002', requestId: 'req-smoke-0002', create: true,
    productData: { name: 'Copy', slug: 'chino-trouser', sku: 'TROUSER-002', price: 1, variants: [] } } });
  assert.equal(dupe.status, 409);
  const inventory = await call('POST', '/api/admin/inventory/set', { as: 'admin', body: { productId: 'prod-trouser-001', requestId: 'inv-smoke-0001',
    variants: [{ sku: 'TROUSER-001-32', size: '32', stock: 7 }], totalStock: 7 } });
  assert.ok(inventory.status < 500, `inventory set returned ${inventory.status}`);
  assert.equal((await call('GET', '/api/admin/pos/status', { as: 'admin' })).status, 200);
  const reconcile = await call('POST', '/api/admin/pos/reconcile', { as: 'admin', body: {} });
  assert.equal(reconcile.status, 200);
  assert.equal((await db.doc('products/prod-shirt-001').get()).data().stock, 10, 'reconcile keeps totals equal to variant stock');
  const imagekit = await call('GET', '/api/imagekit/auth', { as: 'admin' });
  assert.ok([200, 503].includes(imagekit.status));
  assert.equal((await call('DELETE', '/api/imagekit/delete/..%2F..%2Fetc', { as: 'admin' })).status, 400);

  const list = await call('GET', '/api/exchanges/admin/list', { as: 'admin' });
  assert.equal(list.status, 200);
  const exchangeId = (list.json.exchanges || list.json.items || list.json || [])[0]?.id;
  assert.equal((await call('POST', '/api/exchanges/admin/update-status', { as: 'admin', body: { exchangeId: exchangeId || 'none', nextStatus: 'NOT_A_STATUS' } })).status >= 400, true);
  if (exchangeId) {
    await call('POST', '/api/exchanges/admin/approve', { as: 'admin', body: { exchangeId } });
    await call('POST', '/api/exchanges/admin/retry-reverse-pickup', { as: 'admin', body: { exchangeId } });
    await call('POST', '/api/exchanges/admin/reject', { as: 'admin', body: { exchangeId, reason: 'Smoke test' } });
  }
  assert.equal((await call('POST', '/api/exchanges/admin/approve', { as: 'admin', body: { exchangeId: 'missing' } })).status >= 400, true);

  assert.equal((await call('POST', '/api/admin/orders/update-status', { as: 'admin', body: { orderId: 'ORD-DELIVERED-1', status: 'Teleported' } })).status, 422);
  const shipped = await call('POST', '/api/admin/orders/update-status', { as: 'admin', body: { orderId: 'ORD-DELIVERED-1', status: 'Delivered',
    extraPayload: { adminNote: 'ok', totalAmount: 1, userId: 'attacker' } } });
  assert.equal(shipped.status, 200, JSON.stringify(shipped.json));
  const after = (await db.doc('orders/ORD-DELIVERED-1').get()).data();
  assert.equal(after.totalAmount, 899, 'admin status updates never rewrite prices');
  assert.equal(after.userId, 'smoke-customer');
  const shipment = await call('POST', '/api/delhivery/create-shipment', { as: 'admin', body: { orderId: 'ORD-DELIVERED-1' } });
  assert.ok(shipment.status < 500 || shipment.status === 502 || shipment.status === 503);
});

test('POS sync API requires its token and serves the catalog and stock feed', { skip }, async () => {
  assert.equal((await call('GET', '/api/pos/stock-snapshot')).status, 401);
  assert.equal((await call('GET', '/api/pos/stock-snapshot', { headers: { authorization: 'Bearer wrong' } })).status, 401);
  assert.equal((await call('GET', '/api/pos/stock-snapshot', { as: 'pos' })).status, 200);
  assert.equal((await call('GET', '/api/pos/products-sync', { as: 'pos' })).status, 200);
  const changes = await call('GET', '/api/pos/stock-changes', { as: 'pos' });
  assert.equal(changes.status, 200, JSON.stringify(changes.json));
  assert.equal((await call('GET', '/api/pos/stock-sync?after=2020-01-01T00:00:00.000Z', { as: 'pos' })).status, 200);
  for (const [method, path] of [['POST', '/api/pos/products'], ['PUT', '/api/pos/products'], ['DELETE', '/api/pos/products'],
    ['POST', '/api/pos/stock-sync'], ['POST', '/api/pos/stock-changes']]) {
    const res = await call(method, path, { as: 'pos', body: {} });
    assert.ok(res.status >= 400 && res.status < 500, `${method} ${path} with an empty body returned ${res.status}`);
  }
});

test('malformed input never causes a server error', { skip }, async () => {
  const routes = [['POST', '/api/orders/create', 'customer'], ['POST', '/api/orders/cancel', 'customer'], ['POST', '/api/exchanges/create', 'customer'],
    ['POST', '/api/admin/products/upsert', 'admin'], ['POST', '/api/admin/inventory/set', 'admin'], ['POST', '/api/admin/orders/update-status', 'admin'],
    ['POST', '/api/exchanges/admin/update-status', 'admin'], ['POST', '/api/orders/track', undefined], ['POST', '/api/delhivery/pincode/check', undefined],
    ['POST', '/api/otp/verify-otp', undefined], ['POST', '/api/pos/stock-sync', 'pos'], ['POST', '/api/pos/products', 'pos']];
  const bodies = ['{bad json', '[]', '"text"', 'null', JSON.stringify({ items: 'x', orderId: { $gt: '' }, productId: ['a'], status: 5, query: { a: 1 }, pincode: 395007 })];
  for (const [method, path, as] of routes) for (const raw of bodies) await call(method, path, { as, raw });
});

test('no endpoint produced a server error or leaked internals', { skip }, t => {
  assert.ok(calls > 100, `expected the suite to exercise the API (made ${calls} calls)`);
  t.diagnostic(`${calls} requests across ${endpoints.size} endpoints`);
  for (const line of excused) t.diagnostic(`external service not configured in test: ${line}`);
  assert.deepEqual(failures, []);
});
