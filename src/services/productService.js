import { collection, query, where, orderBy, limit, getDocs, doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';
import { getAvailableStock, isProductWebsiteVisible } from '../utils/productUtils.js';

const PRODUCTS = 'products';
const CATEGORIES = 'categories';
const CACHE_TTL_MS = 2 * 60 * 1000; // fast revisits; checkout still force-refreshes stock

// In-Memory & Session Storage Caching + Request Coalescing Layer
let memoryCache = null;
let cacheTimestamp = 0;
let inFlightFetch = null;

// Read from session storage if memory cache is empty
export function getCachedProducts() {
  const now = Date.now();
  if (memoryCache && (now - cacheTimestamp < CACHE_TTL_MS)) {
    return memoryCache;
  }

  try {
    const raw = sessionStorage.getItem('bo_products_cache');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.timestamp && (now - parsed.timestamp < CACHE_TTL_MS) && Array.isArray(parsed.data)) {
        memoryCache = parsed.data;
        cacheTimestamp = parsed.timestamp;
        return memoryCache;
      }
    }
  } catch {
    // Ignore sessionStorage quota or parsing errors
  }
  return null;
}

function setCachedProducts(products) {
  const now = Date.now();
  memoryCache = products;
  cacheTimestamp = now;
  try {
    sessionStorage.setItem('bo_products_cache', JSON.stringify({
      timestamp: now,
      data: products
    }));
  } catch {
    // Ignore storage quota
  }
}

export const updateSingleProductInCache = (productData) => {
  if (!productData || !productData.id) return;
  if (memoryCache && Array.isArray(memoryCache)) {
    const idx = memoryCache.findIndex(p => p.id === productData.id || (p.slug && p.slug === productData.slug));
    if (idx !== -1) {
      memoryCache[idx] = { ...memoryCache[idx], ...productData };
    } else {
      memoryCache.unshift(productData);
    }
  }
  try {
    const raw = sessionStorage.getItem('bo_products_cache');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.data)) {
        const idx = parsed.data.findIndex(p => p.id === productData.id || (p.slug && p.slug === productData.slug));
        if (idx !== -1) {
          parsed.data[idx] = { ...parsed.data[idx], ...productData };
        } else {
          parsed.data.unshift(productData);
        }
        sessionStorage.setItem('bo_products_cache', JSON.stringify(parsed));
      }
    }
  } catch {}
};

export const invalidateProductCache = () => {
  memoryCache = null;
  cacheTimestamp = 0;
  inFlightFetch = null;
  try {
    sessionStorage.removeItem('bo_products_cache');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('bo_products_updated'));
    }
  } catch {}
};

// Holds expire on a minutes scale, so one sweep per tab every 30s is plenty.
// Calls that arrive together (home page + catalog fetch) share one request.
const SWEEP_MIN_INTERVAL_MS = 30_000;
let sweepInFlight = null;
let lastSweepAt = 0;

export function refreshExpiredReservations() {
  if (typeof window === 'undefined') return Promise.resolve();
  if (sweepInFlight) return sweepInFlight;
  if (Date.now() - lastSweepAt < SWEEP_MIN_INTERVAL_MS) return Promise.resolve();
  lastSweepAt = Date.now();
  sweepInFlight = fetch('/api/checkout/reservations/sweep', { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    .then(() => {}, () => { /* Catalog reads remain available if the expiry service is unavailable. */ })
    .finally(() => { sweepInFlight = null; });
  return sweepInFlight;
}

/**
 * Fetch products from Firestore with single-flight deduplication & caching.
 * Resolves in 0ms when cached, and combines simultaneous queries into 1 network call.
 */
export const fetchAllActiveProducts = async (forceRefresh = false) => {
  if (!forceRefresh) {
    const cached = getCachedProducts();
    if (cached) return cached;
  }

  // If already in flight, reuse the exact same promise (coalesce requests)
  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async () => {
    try {
      // Release timed-out checkout holds before reading the catalog. This is
      // also the lazy expiry path on hosts without a frequent background job.
      await refreshExpiredReservations();
      let snapshot;
      try {
        const q = query(collection(db, PRODUCTS), orderBy('createdAt', 'desc'), limit(500));
        snapshot = await getDocs(q);
      } catch (orderErr) {
        console.warn('orderBy query failed, falling back to unordered query:', orderErr.message);
        const fallbackQ = query(collection(db, PRODUCTS), limit(500));
        snapshot = await getDocs(fallbackQ);
      }
      const rawProducts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setCachedProducts(rawProducts);
      return rawProducts;
    } catch (err) {
      console.warn('Firestore fetch failed, falling back to cache if available:', err.message);
      // Resilience: return stale cache or empty array to keep error rate at 0
      if (memoryCache) return memoryCache;
      return [];
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
};

export const isProductInStock = (product) => {
  if (!product) return false;
  if (product.active === false || product.isDeleted === true) return false;

  // Check product-level stock or quantity field
  const totalStock = getAvailableStock(product);
  if (totalStock <= 0) {
    return false;
  }

  // If product has variants, at least one variant must have stock > 0, and total variant stock must be > 0
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const totalVarStock = product.variants.reduce((sum, v) => sum + getAvailableStock(v), 0);
    if (totalVarStock <= 0) return false;

    const hasVariantInStock = product.variants.some(v => {
      return getAvailableStock(v) > 0;
    });
    if (!hasVariantInStock) return false;
  }

  return true;
};

/**
 * Fast search helper querying full active catalog for instant suggestion dropdowns
 */
export const searchProducts = async (searchQuery, maxResults = 8) => {
  if (!searchQuery || !searchQuery.trim()) return [];
  const rawList = await fetchAllActiveProducts();
  const q = searchQuery.toLowerCase().trim();
  const matched = rawList.filter(p => {
    if (!isProductWebsiteVisible(p) || !isProductInStock(p)) return false;
    const name = (p.name || '').toLowerCase();
    const category = (p.category || '').toLowerCase();
    const subCategory = (p.subCategory || '').toLowerCase();
    const sku = (p.sku || '').toLowerCase();
    return name.includes(q) || category.includes(q) || subCategory.includes(q) || sku.includes(q);
  });
  return matched.slice(0, maxResults);
};

export const selectShopProducts = (rawList, category = 'All', sortBy = 'newest') => {
  let products = rawList.filter(isProductWebsiteVisible);

  // 1. Filter Category
  if (category && category !== 'All') {
    const catLower = String(category).toLowerCase().trim();
    products = products.filter(p => {
      const pCat = String(p.category || '').toLowerCase().trim();
      const pCatId = String(p.categoryId || '').toLowerCase().trim();
      return pCat === catLower || pCatId === catLower;
    });
  }

  // 2. Sort
  products.sort((a, b) => {
    if (sortBy === 'price-asc') {
      const pA = a.salePrice || a.price || 0;
      const pB = b.salePrice || b.price || 0;
      return pA - pB;
    }
    if (sortBy === 'price-desc') {
      const pA = a.salePrice || a.price || 0;
      const pB = b.salePrice || b.price || 0;
      return pB - pA;
    }
    if (sortBy === 'best-selling') {
      return (b.rating || 0) - (a.rating || 0);
    }
    // Default newest
    const timeA = a.createdAt?.seconds || (typeof a.createdAt === 'number' ? a.createdAt : 0);
    const timeB = b.createdAt?.seconds || (typeof b.createdAt === 'number' ? b.createdAt : 0);
    return timeB - timeA;
  });

  return {
    products,
    lastVisible: null,
    hasMore: false
  };
};

export const getShopProducts = async (category = 'All', sortBy = 'newest', _lastDocSnap = null, _pageSize = 12, forceRefresh = false) =>
  selectShopProducts(await fetchAllActiveProducts(forceRefresh), category, sortBy);

export const selectNewArrivals = (rawList, qty = 4) => {
  const products = rawList.filter(p => isProductWebsiteVisible(p) && isProductInStock(p));

  const tenDaysAgo = new Date();
  tenDaysAgo.setDate(tenDaysAgo.getDate() - 15);

  // Filter by date dynamically 
  const filtered = products.filter(p => {
    if (!p.createdAt) return true;
    const created = p.createdAt.toDate ? p.createdAt.toDate() : new Date(p.createdAt);
    return created >= tenDaysAgo;
  });

  const list = filtered.length > 0 ? filtered : products;
  list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  return list.slice(0, qty);
};

export const getNewArrivals = async (qty = 4, forceRefresh = false) =>
  selectNewArrivals(await fetchAllActiveProducts(forceRefresh), qty);

export const selectSaleProducts = (rawList, qty = 4) => {
  const now = new Date();

  // Filter locally
  const saleList = rawList.filter(p => {
    if (!isProductWebsiteVisible(p) || !p.offerEnabled || !isProductInStock(p)) return false;

    const end = p.offerEndAt ? (p.offerEndAt.toDate ? p.offerEndAt.toDate() : new Date(p.offerEndAt)) : null;
    const start = p.offerStartAt ? (p.offerStartAt.toDate ? p.offerStartAt.toDate() : new Date(p.offerStartAt)) : null;

    if (end && end <= now) return false;
    if (start && start > now) return false;

    return true;
  });

  return saleList.slice(0, qty);
};

export const getSaleProducts = async (qty = 4) =>
  selectSaleProducts(await fetchAllActiveProducts(), qty);

export const getTrendingProducts = async (qty = 12) => {
  const rawList = await fetchAllActiveProducts();
  const trending = rawList.filter(p => isProductWebsiteVisible(p) && isProductInStock(p) && (p.isTrending === true || p.trending === true));
  return trending.slice(0, qty);
};

export const getProductBySlug = async (slug, forceRefresh = false) => {
  if (!slug) return null;

  // 1. Instant check in memory cache (only if not forcing refresh)
  if (!forceRefresh) {
    const cached = getCachedProducts();
    if (cached) {
      const found = cached.find(p => p.slug === slug || p.id === slug);
      if (found) return isProductWebsiteVisible(found) ? found : null;
    }
  }

  // 2. Direct Firestore query
  try {
    const q = query(collection(db, PRODUCTS), where('slug', '==', slug), limit(1));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const productData = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
      updateSingleProductInCache(productData);
      return isProductWebsiteVisible(productData) ? productData : null;
    }

    // Fallback: lookup by direct Firestore document ID
    const docSnap = await getDoc(doc(db, PRODUCTS, slug));
    if (docSnap.exists()) {
      const productData = { id: docSnap.id, ...docSnap.data() };
      updateSingleProductInCache(productData);
      return isProductWebsiteVisible(productData) ? productData : null;
    }

    return null;
  } catch (err) {
    console.error('Error fetching product by slug or id:', err);
    return null;
  }
};

export const subscribeToProduct = (docId, onUpdate) => {
  if (!docId) return () => {};
  try {
    const unsub = onSnapshot(doc(db, PRODUCTS, docId), (docSnap) => {
      if (docSnap.exists()) {
        const fresh = { id: docSnap.id, ...docSnap.data() };
        updateSingleProductInCache(fresh);
        onUpdate?.(fresh);
      }
    }, (err) => {
      console.warn('Real-time product listener error:', err.message);
    });
    return unsub;
  } catch (err) {
    console.warn('Could not establish product subscription:', err);
    return () => {};
  }
};

// Keep an open shop page in sync with stock and catalog writes.
// A one-time getDocs/cache read cannot observe changes in another process.
export const subscribeToCatalog = (onUpdate, onError = () => {}) => {
  const catalogQuery = query(collection(db, PRODUCTS), orderBy('createdAt', 'desc'), limit(500));
  return onSnapshot(catalogQuery, (snapshot) => {
    const products = snapshot.docs.map(product => ({ id: product.id, ...product.data() }));
    setCachedProducts(products);
    onUpdate(products);
  }, onError);
};

export const getRelatedProducts = async (categoryOrId, excludeProductId, qty = 4) => {
  try {
    const rawList = await fetchAllActiveProducts();
    const excludeStr = excludeProductId ? String(excludeProductId).trim().toLowerCase() : null;
    let all = rawList.filter(p => {
      if (!isProductWebsiteVisible(p) || !isProductInStock(p)) return false;
      if (!excludeStr) return true;
      const pid = String(p.id || '').trim().toLowerCase();
      const pslug = String(p.slug || '').trim().toLowerCase();
      return pid !== excludeStr && pslug !== excludeStr;
    });

    if (!categoryOrId) return all.slice(0, qty);

    const target = String(categoryOrId).toLowerCase().trim();
    let matches = all.filter(p => {
      const pCat = String(p.category || '').toLowerCase().trim();
      const pCatId = String(p.categoryId || '').toLowerCase().trim();
      return pCat === target || pCatId === target;
    });

    if (matches.length < qty) {
      const matchIds = new Set(matches.map(m => m.id));
      const backfill = all.filter(p => !matchIds.has(p.id));
      matches = [...matches, ...backfill];
    }

    return matches.slice(0, qty);
  } catch (err) {
    console.error('Error in getRelatedProducts:', err);
    return [];
  }
};

export const getCategories = async () => {
  try {
    const q = query(
      collection(db, CATEGORIES),
      where('active', '==', true),
      orderBy('displayOrder', 'asc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (err) {
    console.warn('Error fetching categories:', err.message);
    return [];
  }
};
