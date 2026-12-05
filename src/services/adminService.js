import { collection, doc, setDoc, deleteDoc, getDocs, getDoc, query, orderBy, onSnapshot, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { db, auth } from '../firebase/firebaseConfig';
import { getBackendUrl } from '../utils/apiConfig';
import { invalidateProductCache } from './productService';

const PRODUCTS = 'products';

async function saveProductThroughServer(productId, productData, create) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Admin authentication is required to save products.');
  const body = JSON.stringify({ productId, productData, create, requestId: globalThis.crypto.randomUUID() });
  const embeddedImages = (body.match(/data:image\//g) || []).length;
  if (body.length > 900 * 1024) {
    throw new Error(embeddedImages
      ? `Product is too large to save because ${embeddedImages} image(s) failed to upload to ImageKit and were embedded directly. Remove those images and upload them again.`
      : 'Product is too large to save (over 900 KB). Shorten the description or reduce the number of variants.');
  }
  const response = await fetch(`${getBackendUrl()}/api/admin/products/upsert`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 413) throw new Error('Product data is too large to send. Remove images that failed to upload and upload them again.');
    if (response.status === 401 || response.status === 403) throw new Error('Your admin login has expired. Please sign out and sign in again.');
    throw new Error(data.error || `Unable to save product (server returned ${response.status}).`);
  }
  return data;
}

// Delete a single image from ImageKit (authenticated admin only)
export const deleteProductImage = async (fileId) => {
  if (!fileId) return;
  try {
    const backendUrl = getBackendUrl();
    const token = await auth.currentUser?.getIdToken();
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${backendUrl}/api/imagekit/delete/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers
    });
    if (!response.ok) throw new Error(`ImageKit cleanup failed (${response.status}).`);
  } catch (err) {
    console.error("ImageKit delete error:", err);
  }
};

// Returns a new valid document ID before actually saving document
export const generateProductId = () => {
  return doc(collection(db, PRODUCTS)).id;
};

// Sanitize sizeGuide for Firestore to prevent "Property array contains an invalid nested entity" errors
export const sanitizeSizeGuideForFirestore = (sizeGuide) => {
  if (!sizeGuide) return { enabled: false, unit: 'in', columns: [], rows: [] };
  const columns = Array.isArray(sizeGuide.columns) ? sizeGuide.columns.map(c => String(c ?? '')) : [];
  return {
    enabled: Boolean(sizeGuide.enabled),
    unit: sizeGuide.unit === 'cm' ? 'cm' : 'in',
    imageUrl: typeof sizeGuide.imageUrl === 'string' ? sizeGuide.imageUrl : '',
    imageFileId: typeof sizeGuide.imageFileId === 'string' ? sizeGuide.imageFileId : '',
    columns,
    rows: Array.isArray(sizeGuide.rows)
      ? sizeGuide.rows.map(row => {
        let cells = [];
        if (Array.isArray(row)) {
          cells = row;
        } else if (row && typeof row === 'object' && Array.isArray(row.cells)) {
          cells = row.cells;
        } else if (row && typeof row === 'object') {
          cells = columns.map((col, idx) => row[`c${idx}`] ?? row[idx] ?? row[col] ?? '');
        }
        // Store as a flat key-value object (c0, c1, ...) without any nested arrays inside
        const rowObj = {};
        cells.forEach((val, idx) => {
          rowObj[`c${idx}`] = val !== undefined && val !== null ? String(val) : '';
        });
        return rowObj;
      })
      : []
  };
};

// Normalize sizeGuide from Firestore back into standard 2D array format for UI components
export const normalizeSizeGuideFromFirestore = (sizeGuide) => {
  if (!sizeGuide) return { enabled: false, unit: 'in', columns: [], rows: [] };
  const columns = Array.isArray(sizeGuide.columns) ? sizeGuide.columns : [];
  const rows = Array.isArray(sizeGuide.rows)
    ? sizeGuide.rows.map(row => {
      if (Array.isArray(row)) return row;
      if (row && typeof row === 'object') {
        if (Array.isArray(row.cells)) return row.cells;
        return columns.map((col, idx) => row[`c${idx}`] ?? row[idx] ?? row[col] ?? '');
      }
      return [];
    })
    : [];
  return {
    enabled: Boolean(sizeGuide.enabled),
    unit: sizeGuide.unit === 'cm' ? 'cm' : 'in',
    imageUrl: typeof sizeGuide.imageUrl === 'string' ? sizeGuide.imageUrl : '',
    imageFileId: typeof sizeGuide.imageFileId === 'string' ? sizeGuide.imageFileId : '',
    columns,
    rows
  };
};

const ADMIN_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes cache for fast admin page navigation
let adminProductsCache = null;
let adminProductsCacheTimestamp = 0;
let inFlightAdminFetch = null;

export const getCachedAdminProducts = () => {
  const now = Date.now();
  if (adminProductsCache && (now - adminProductsCacheTimestamp < ADMIN_CACHE_TTL_MS)) {
    return adminProductsCache;
  }
  try {
    const raw = sessionStorage.getItem('bo_admin_products_cache');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.timestamp && (now - parsed.timestamp < ADMIN_CACHE_TTL_MS) && Array.isArray(parsed.data)) {
        adminProductsCache = parsed.data;
        adminProductsCacheTimestamp = parsed.timestamp;
        return adminProductsCache;
      }
    }
  } catch {}
  return null;
};

export const invalidateAdminProductsCache = () => {
  adminProductsCache = null;
  adminProductsCacheTimestamp = 0;
  inFlightAdminFetch = null;
  try {
    sessionStorage.removeItem('bo_admin_products_cache');
  } catch {}
};

// Sort in the browser instead of Firestore orderBy('createdAt'), which silently drops
// products that have no createdAt field (the POS counts every product).
const createdMillis = p => { const c = p?.createdAt; if (!c) return 0; if (typeof c.toMillis === 'function') return c.toMillis(); if (typeof c.seconds === 'number') return c.seconds * 1000; const t = Date.parse(c); return Number.isFinite(t) ? t : 0; };
const newestFirst = (a, b) => createdMillis(b) - createdMillis(a);

// Admin fetching all products with instant cache & background sync capability
/** Live Firestore listener for product and stock changes in admin. */
export const subscribeAdminProducts = (onUpdate, onError = () => {}) => {
  const q = query(collection(db, PRODUCTS));
  return onSnapshot(
    q,
    (snapshot) => {
      const data = snapshot.docs.map(d => {
        const item = d.data();
        return {
          id: d.id,
          ...item,
          ...(item.sizeGuide ? { sizeGuide: normalizeSizeGuideFromFirestore(item.sizeGuide) } : {})
        };
      }).filter(p => p.isDeleted !== true).sort(newestFirst);
      adminProductsCache = data;
      adminProductsCacheTimestamp = Date.now();
      try {
        sessionStorage.setItem('bo_admin_products_cache', JSON.stringify({
          timestamp: adminProductsCacheTimestamp,
          data
        }));
      } catch {}
      onUpdate(data);
    },
    onError
  );
};

export const getAdminProducts = async (forceRefresh = false) => {
  if (!forceRefresh) {
    const cached = getCachedAdminProducts();
    if (cached) return cached;
  }
  if (inFlightAdminFetch) return inFlightAdminFetch;

  inFlightAdminFetch = (async () => {
    try {
      const q = query(collection(db, PRODUCTS));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(d => {
        const item = d.data();
        return {
          id: d.id,
          ...item,
          ...(item.sizeGuide ? { sizeGuide: normalizeSizeGuideFromFirestore(item.sizeGuide) } : {})
        };
      }).filter(p => p.isDeleted !== true).sort(newestFirst);
      adminProductsCache = data;
      adminProductsCacheTimestamp = Date.now();
      try {
        sessionStorage.setItem('bo_admin_products_cache', JSON.stringify({
          timestamp: adminProductsCacheTimestamp,
          data
        }));
      } catch {}
      return data;
    } finally {
      inFlightAdminFetch = null;
    }
  })();

  return inFlightAdminFetch;
};

export const getAdminProductById = async (id) => {
  const docRef = doc(db, PRODUCTS, id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) return null;
  const data = docSnap.data();
  return {
    id: docSnap.id,
    ...data,
    ...(data.sizeGuide ? { sizeGuide: normalizeSizeGuideFromFirestore(data.sizeGuide) } : {})
  };
}

// Purchase rates the POS keeps privately (they are not on the public product document).
export const getAdminProductCosts = async (id) => {
  await auth.authStateReady?.();
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Admin authentication is required.');
  const response = await fetch(`${getBackendUrl()}/api/admin/products/${encodeURIComponent(id)}/costs`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Unable to load purchase rates (server returned ${response.status}).`);
  return response.json();
};

/** Fills the private purchase rates into a product, keeping any rate already on the document. */
export const withPrivateCosts = (product, costs) => {
  if (!product || !costs) return product;
  const bySku = new Map((costs.variants || []).map(v => [String(v.sku).toLowerCase(), Number(v.costPrice)]));
  const productCost = Number(costs.costPrice) > 0 ? Number(costs.costPrice) : undefined;
  return {
    ...product,
    ...(productCost ? { costPrice: productCost } : {}),
    variants: Array.isArray(product.variants) ? product.variants.map(v => {
      const cost = bySku.get(String(v?.sku || '').toLowerCase());
      return cost > 0 ? { ...v, costPrice: cost } : v;
    }) : product.variants
  };
};

// Auto-detect duplicate product names and slugs
export const ensureUniqueProductNameAndSlug = async (name, slug, excludeId = null) => {
  try {
    // 1. Keep original Name (Don't append numbers)
    let finalName = String(name || '').trim();

    // 2. Ensure unique Slug
    let baseSlug = String(slug || '').trim().toLowerCase();
    if (!baseSlug && finalName) {
      baseSlug = finalName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    } else if (baseSlug) {
      baseSlug = baseSlug.replace(/-\d+$/, '');
    }
    let finalSlug = baseSlug;
    if (finalSlug) {
      // Only fetch products whose slug starts with this base (was: download the whole catalogue).
      const snap = await getDocs(query(
        collection(db, PRODUCTS),
        where('slug', '>=', baseSlug),
        where('slug', '<=', `${baseSlug}`)
      ));
      const existingSlugs = new Set(
        snap.docs
          .filter(d => (!excludeId || d.id !== excludeId) && d.data().isDeleted !== true)
          .map(d => String(d.data().slug || '').trim().toLowerCase())
      );

      if (existingSlugs.has(finalSlug.toLowerCase())) {
        let counter = 1;
        while (existingSlugs.has(`${baseSlug}-${counter}`.toLowerCase())) {
          counter++;
        }
        finalSlug = `${baseSlug}-${counter}`;
      }
    }

    return { name: finalName, slug: finalSlug };
  } catch (err) {
    console.warn('ensureUniqueProductNameAndSlug check fallback:', err);
    return { name, slug };
  }
};

// Create new product 
export const createProduct = async (productData, preGeneratedId = null) => {
  const { name: uniqueName, slug: uniqueSlug } = await ensureUniqueProductNameAndSlug(
    productData.name,
    productData.slug,
    preGeneratedId
  );

  const newRef = preGeneratedId ? doc(db, PRODUCTS, preGeneratedId) : doc(collection(db, PRODUCTS));
  const payload = {
    ...productData,
    // The Firestore document ID is the durable website-side integration ID.
    // It is generated before the write, so it is stable across edits and sync retries.
    webProductId: productData.webProductId || newRef.id,
    integrationOrigin: productData.integrationOrigin || 'website',
    name: uniqueName || productData.name,
    slug: uniqueSlug || productData.slug,
    ...(productData.sizeGuide ? { sizeGuide: sanitizeSizeGuideForFirestore(productData.sizeGuide) } : {}),
  };
  await saveProductThroughServer(newRef.id, payload, true);
  invalidateProductCache();
  invalidateAdminProductsCache();
  return { id: newRef.id, name: uniqueName, slug: uniqueSlug };
};

// Update product
export const updateProduct = async (id, productData) => {
  let uniqueName = productData.name;
  let uniqueSlug = productData.slug;
  if (productData.name || productData.slug) {
    const unique = await ensureUniqueProductNameAndSlug(productData.name, productData.slug, id);
    uniqueName = unique.name;
    uniqueSlug = unique.slug;
  }

  const docRef = doc(db, PRODUCTS, id);
  const payload = {
    ...productData,
    ...(uniqueName ? { name: uniqueName } : {}),
    ...(uniqueSlug ? { slug: uniqueSlug } : {}),
    ...(productData.sizeGuide ? { sizeGuide: sanitizeSizeGuideForFirestore(productData.sizeGuide) } : {}),
  };
  await saveProductThroughServer(docRef.id, payload, false);
  invalidateProductCache();
  invalidateAdminProductsCache();
  return { id, name: uniqueName, slug: uniqueSlug };
};

// Deactivate product
export const deactivateProduct = async (id) => {
  const docRef = doc(db, PRODUCTS, id);
  await updateDoc(docRef, { active: false, updatedAt: serverTimestamp() });
  invalidateProductCache();
  invalidateAdminProductsCache();
};

// Toggle Trending Status
export const toggleProductTrending = async (id, isTrending) => {
  const docRef = doc(db, PRODUCTS, id);
  await updateDoc(docRef, { isTrending, updatedAt: serverTimestamp() });
  invalidateProductCache();
  invalidateAdminProductsCache();
};

// Hard Delete
export const deleteProduct = async (id) => {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Admin authentication is required.');
  const response = await fetch(`${getBackendUrl()}/api/admin/products/${encodeURIComponent(id)}/delete`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Unable to delete product.');
  invalidateProductCache();
  invalidateAdminProductsCache();
  return result;
};

// Simple Stats Method
export const getAdminStats = async (products) => {
  const total = products.length;
  let active = 0;
  let activeSales = 0;
  let outOfStock = 0;
  let lowStock = 0;

  const now = new Date();

  products.forEach(p => {
    if (p.active) active++;
    if (p.offerEnabled) {
      const start = p.offerStartAt ? new Date(p.offerStartAt) : null;
      const end = p.offerEndAt ? new Date(p.offerEndAt) : null;
      if ((!start || start <= now) && (!end || end > now)) {
        activeSales++;
      }
    }
    if (p.stock === 0) outOfStock++;
    else if (p.stock > 0 && p.stock <= 5) lowStock++;
  });

  let totalOrders = 0;
  try {
    const ordersSnap = await getDocs(collection(db, 'orders'));
    totalOrders = ordersSnap.docs.filter(isWebsiteOrder).length;
  } catch (e) {
    console.log('No orders yet or security rule restriction:', e.message);
  }

  return { total, active, activeSales, outOfStock, lowStock, totalOrders };
}

// ─── ADMIN: ORDERS ────────────────────────────────────────────────────────────
function isWebsiteOrder(snapshot) {
  const order = snapshot.data();
  return order.createdBy !== 'admin-pos' && String(order.channel).toLowerCase() !== 'pos' && !/^(POS|EX)-/.test(snapshot.id);
}

const adminOrdersQuery = () => query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
const adminOrderRows = (snapshot, includePOS) => snapshot.docs
  .filter(order => includePOS || isWebsiteOrder(order))
  .map(order => ({ ...order.data(), id: order.id, channel: isWebsiteOrder(order) ? 'Website' : 'POS' }));

export const subscribeToAdminOrders = (onUpdate, onError) =>
  onSnapshot(adminOrdersQuery(), snapshot => onUpdate(adminOrderRows(snapshot, true)), onError);

export const getAdminOrders = async ({ includePOS = false } = {}) => {
  try {
    return adminOrderRows(await getDocs(adminOrdersQuery()), includePOS);
  } catch (err) {
    console.error('Error fetching admin orders:', err);
    return [];
  }
};

export const updateOrderStatus = async (orderId, status, extraPayload = {}) => {
  let backendFailure = null;
  // 1. First attempt update via trusted backend API (bypasses Firestore client security limits)
  try {
    const backendUrl = getBackendUrl();
    const token = await auth.currentUser?.getIdToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${backendUrl}/api/admin/orders/update-status`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ orderId, status, extraPayload })
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    } else {
      const errData = await res.json().catch(() => ({}));
      backendFailure = errData.error || res.statusText;
      console.warn('Backend update-status returned non-ok status:', backendFailure);
    }
  } catch (backendErr) {
    backendFailure = backendErr.message;
    console.warn('Backend update-status attempt failed, falling back to direct Firestore:', backendErr.message);
  }

  // Cancellation also changes inventory and must only run through the trusted,
  // transactional endpoint. A browser-only fallback would leave stock incorrect.
  if (status === 'Cancelled') {
    throw new Error(backendFailure || 'The secure cancellation service is unavailable. Please try again.');
  }

  // 2. Direct Firestore fallback
  const docRef = doc(db, 'orders', orderId);
  const snapshot = await getDoc(docRef);
  if (!snapshot.exists() || !isWebsiteOrder(snapshot)) {
    throw new Error('Select a website order for delivery updates.');
  }
  const firestorePayload = { status, ...extraPayload, updatedAt: serverTimestamp() };
  if (status === 'Delivered') {
    firestorePayload.shipmentStatus = 'DELIVERED';
    if (!firestorePayload.deliveredAt) firestorePayload.deliveredAt = serverTimestamp();
  } else if (status === 'Shipped') {
    if (!firestorePayload.shipmentStatus) firestorePayload.shipmentStatus = 'IN_TRANSIT';
    if (!firestorePayload.shippedAt) firestorePayload.shippedAt = serverTimestamp();
  } else if (status === 'Cancelled') {
    firestorePayload.shipmentStatus = 'CANCELLED';
    if (!firestorePayload.cancelledAt) firestorePayload.cancelledAt = serverTimestamp();
  } else if (status === 'Processing') {
    firestorePayload.shipmentStatus = 'PROCESSING';
  }

  await updateDoc(docRef, firestorePayload);
  return { success: true, orderId, status };
};

export const updateOrderShipment = async (orderId, shipmentData) => {
  const docRef = doc(db, 'orders', orderId);
  const snapshot = await getDoc(docRef);
  if (!snapshot.exists() || !isWebsiteOrder(snapshot)) {
    throw new Error('Select a website order for shipment.');
  }
  await updateDoc(docRef, {
    status: 'Shipped',
    waybill: shipmentData.waybill,
    courier: shipmentData.courier || 'Delhivery Express',
    trackingUrl: shipmentData.trackingUrl,
    pickupScheduled: true,
    pickupAgentNotified: true,
    pickupAgentStatus: shipmentData.pickupAgentStatus || 'Notified & Dispatched for Courier Pickup',
    pickupDispatchedAt: shipmentData.pickupDispatchedAt || new Date().toISOString(),
    shippedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
};


// ─── ADMIN: CUSTOMERS ─────────────────────────────────────────────────────────
export const getAdminCustomers = async () => {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error('Error fetching customers:', err);
    return [];
  }
};

// ─── ADMIN: INVENTORY ─────────────────────────────────────────────────────────
export const updateProductVariantStock = async (productId, variants, totalStock) => {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Admin authentication is required to update inventory.');
  const response = await fetch(`${getBackendUrl()}/api/admin/inventory/set`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      productId,
      variants,
      totalStock,
      requestId: globalThis.crypto.randomUUID()
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Unable to update inventory.');

  // Sync admin products cache in memory and session storage
  if (adminProductsCache && Array.isArray(adminProductsCache)) {
    adminProductsCache = adminProductsCache.map(p =>
      p.id === productId ? { ...p, variants, stock: totalStock } : p
    );
    try {
      sessionStorage.setItem('bo_admin_products_cache', JSON.stringify({
        timestamp: adminProductsCacheTimestamp || Date.now(),
        data: adminProductsCache
      }));
    } catch {}
  }
  // Keep storefront inventory in sync
  invalidateProductCache();
};

export const restoreOrderStock = async (items = []) => {
  if (!Array.isArray(items) || items.length === 0) return;
  for (const item of items) {
    try {
      const prodId = item.productId || item.id;
      if (!prodId) continue;
      const productRef = doc(db, PRODUCTS, prodId);
      const productSnap = await getDoc(productRef);
      if (!productSnap.exists()) continue;

      const prodData = productSnap.data();
      const variants = Array.isArray(prodData.variants) ? [...prodData.variants] : [];
      const orderedQty = item.quantity || 1;
      const orderedSize = item.size || item.selectedSize || null;
      const orderedColor = item.color || item.selectedColor || null;

      if (variants.length > 0 && orderedSize) {
        const cleanSize = String(orderedSize).trim().toLowerCase();
        const cleanColor = orderedColor ? String(orderedColor).trim().toLowerCase() : null;

        let matchIdx = variants.findIndex(v => {
          const vSize = String(v.size || '').trim().toLowerCase();
          if (vSize !== cleanSize) return false;
          if (!cleanColor) return true;
          const vCol = String(v.color || '').trim().toLowerCase();
          return vCol === cleanColor || vCol === 'standard' || vCol === 'default';
        });
        if (matchIdx < 0) {
          matchIdx = variants.findIndex(v => String(v.size || '').trim().toLowerCase() === cleanSize);
        }

        if (matchIdx >= 0) {
          const currentStock = parseInt(variants[matchIdx].stock, 10) || 0;
          variants[matchIdx] = {
            ...variants[matchIdx],
            stock: currentStock + orderedQty
          };
          const newTotalStock = variants.reduce((sum, v) => sum + (parseInt(v.stock, 10) || 0), 0);
          await updateDoc(productRef, {
            variants,
            stock: newTotalStock,
            updatedAt: serverTimestamp()
          });
        }
      } else {
        const currentStock = parseInt(prodData.stock, 10) || 0;
        await updateDoc(productRef, {
          stock: currentStock + orderedQty,
          updatedAt: serverTimestamp()
        });
      }
    } catch (err) {
      console.warn('Error restoring stock for item:', err);
    }
  }
};

// ─── ADMIN: COUPONS ───────────────────────────────────────────────────────────
export const getAdminCoupons = async () => {
  try {
    const snap = await getDocs(collection(db, 'coupons'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    return [];
  }
};

export const createCoupon = async (couponData) => {
  const docRef = doc(collection(db, 'coupons'));
  await setDoc(docRef, {
    ...couponData,
    code: couponData.code.toUpperCase().trim(),
    createdAt: serverTimestamp()
  });
  return docRef.id;
};

export const deleteCoupon = async (id) => {
  await deleteDoc(doc(db, 'coupons', id));
};

// Only one coupon can be featured in the storefront top announcement bar.
// Pass null to stop showing any coupon there.
export const setTopBarCoupon = async (id, coupons = []) => {
  await Promise.all(coupons
    .filter(c => c.id !== id && c.showInTopBar === true)
    .map(c => updateDoc(doc(db, 'coupons', c.id), { showInTopBar: false })));
  if (id) await updateDoc(doc(db, 'coupons', id), { showInTopBar: true });
};

// ─── ADMIN: SETTINGS ──────────────────────────────────────────────────────────
export const DEFAULT_OFFERS_CONFIG = {
  enabled: true,
  title: 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!',
  categories: ['all'],
  items: [
    {
      id: 'offer-1',
      text: 'FREE Delivery on all Prepaid Orders!',
      icon: 'shipping',
      link: ''
    },
    {
      id: 'offer-2',
      text: 'Buy 4 & get Flat Rs. 1250 OFF',
      icon: 'discount',
      link: ''
    },
    {
      id: 'offer-3',
      text: 'Enjoy an Additional 5% OFF on prepaid orders!',
      icon: 'discount',
      link: ''
    },
    {
      id: 'offer-4',
      text: 'International Orders? WhatsApp Us on +91 84602 33020 for Assistance!',
      icon: 'whatsapp',
      link: 'https://wa.me/918460233020'
    }
  ]
};

export const getStoreSettings = async () => {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (snap.exists()) {
      const data = snap.data();
      const rawOffers = data.offersConfig || DEFAULT_OFFERS_CONFIG;
      const sanitizedItems = Array.isArray(rawOffers.items)
        ? rawOffers.items.map(item => {
            if (typeof item === 'string') {
              return item.replace(/77372\s*25825/g, '84602 33020');
            }
            return {
              ...item,
              text: String(item.text || '').replace(/77372\s*25825/g, '84602 33020'),
              link: String(item.link || '').replace(/7737225825/g, '918460233020')
            };
          })
        : DEFAULT_OFFERS_CONFIG.items;

      return {
        ...data,
        offersConfig: {
          ...rawOffers,
          items: sanitizedItems
        }
      };
    }
    return {
      storeName: "Brothers Outfit Gallery",
      phone: "+91 84602 33020",
      email: "brothersoutfitgallery@gmail.com",
      address: "FF 57, Pratham Square, Sahakari Jin Rd, Anant Vihar Society, Himatnagar, Gujarat 383001",
      whatsappNumber: "918460233020",
      freeShippingMin: 1500,
      autoDiscountThreshold: 2000,
      autoDiscountAmount: 250,
      exchangeWindowDays: 2,
      offersConfig: DEFAULT_OFFERS_CONFIG
    };
  } catch (err) {
    return {
      offersConfig: DEFAULT_OFFERS_CONFIG
    };
  }
};

export const saveStoreSettings = async (settingsData) => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      const response = await fetch(`${getBackendUrl()}/api/admin/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ settings: settingsData })
      });
      if (response.ok) {
        return;
      }
    }
  } catch (err) {
    console.warn('Server settings save fallback to client Firestore:', err);
  }

  await setDoc(doc(db, 'settings', 'store'), {
    ...settingsData,
    updatedAt: serverTimestamp()
  }, { merge: true });
};

// ─── ADMIN: REVIEWS ───────────────────────────────────────────────────────────
export const getAdminReviews = async () => {
  try {
    const snap = await getDocs(collection(db, 'reviews'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    return [];
  }
};

export const deleteReview = async (id) => {
  await deleteDoc(doc(db, 'reviews', id));
};

// ─── ADMIN: HOMEPAGE SECTIONS ──────────────────────────────────────────────────
export { getHomepageConfig, saveHomepageConfig } from './configService';

// Temporary Seeder
export const seedDemoProducts = async () => {
  const dummyProduct1 = {
    name: 'Premium Oversized Cotton Shirt',
    slug: 'premium-oversized-cotton-shirt-' + Date.now(),
    sku: 'SH-OVR-01',
    categoryId: 'Shirts',
    shortDescription: 'Drop-shoulder relaxed fit premium cotton.',
    description: 'Constructed from heavy-weight 100% pure cotton for a structured drop-shoulder fit.',
    mrp: 2999,
    salePrice: 1499,
    price: 1499,
    compareAtPrice: 2999,
    discountPercentage: 50,
    images: ['https://placehold.co/600x800/18181b/ffffff/png?text=Oversized+Shirt'],
    colors: [{ name: 'Black', hex: '#000000' }, { name: 'White', hex: '#FFFFFF' }],
    variants: [
      { id: 'Black-M-1', color: 'Black', size: 'M', sku: 'SH-OVR-01-B-M', stock: 15 },
      { id: 'Black-L-1', color: 'Black', size: 'L', sku: 'SH-OVR-01-B-L', stock: 10 },
      { id: 'White-M-1', color: 'White', size: 'M', sku: 'SH-OVR-01-W-M', stock: 5 },
    ],
    offerEnabled: false,
    stock: 30,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const dummyProduct2 = {
    name: 'Limited Edition Graphic Tee',
    slug: 'limited-edition-graphic-tee-' + Date.now(),
    sku: 'TE-GR-05',
    categoryId: 'T-Shirts',
    shortDescription: 'Exclusive graphic print.',
    description: 'High-density graphic print on premium cotton-blend fabric.',
    mrp: 1499,
    salePrice: 999,
    price: 999,
    compareAtPrice: 1499,
    discountPercentage: 33,
    images: ['https://placehold.co/600x800/18181b/facc15/png?text=Graphic+Tee'],
    colors: [{ name: 'Navy', hex: '#1e3a8a' }],
    variants: [
      { id: 'Navy-L-2', color: 'Navy', size: 'L', sku: 'TE-GR-05-N-L', stock: 3 },
      { id: 'Navy-XL-2', color: 'Navy', size: 'XL', sku: 'TE-GR-05-N-XL', stock: 0 },
    ],
    offerEnabled: true,
    offerStartAt: new Date(Date.now() - 100000).toISOString(),
    offerEndAt: new Date(Date.now() + 86400000 * 5).toISOString(),
    stock: 3,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const newRef1 = doc(collection(db, PRODUCTS));
  await setDoc(newRef1, dummyProduct1);

  const newRef2 = doc(collection(db, PRODUCTS));
  await setDoc(newRef2, dummyProduct2);
};

// ─── POS Sync Monitoring & Reconciliation ────────────────────────────────────
export const getPosSyncStatus = async () => {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Admin authentication required.');
  const res = await fetch(`${getBackendUrl()}/api/admin/pos/status`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to fetch POS sync status.');
  return data;
};

export const reconcilePosInventory = async () => {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Admin authentication required.');
  const res = await fetch(`${getBackendUrl()}/api/admin/pos/reconcile`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to reconcile inventory.');
  invalidateProductCache();
  return data;
};
