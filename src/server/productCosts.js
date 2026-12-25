// Purchase rates are business-private. The POS keeps them in `erp_productCostPrices/{productId}`
// (server-only) and removes them from the public `products` documents when it saves a product.
// Mirrors pos/server/productCosts.ts so the website admin reads and writes the same record.
export const COST_COLLECTION = 'erp_productCostPrices';
const COST_FIELDS = ['costPrice', 'cost_price', 'purchasePrice', 'purchase_price'];

const positive = (value) => {
  if (value === null || value === undefined || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
};

function firstCost(source) {
  if (!source || typeof source !== 'object') return undefined;
  for (const field of COST_FIELDS) {
    const value = positive(source[field]);
    if (value !== undefined) return value;
  }
  return undefined;
}

export function parseCostRecord(data) {
  if (!data) return { costPrice: null, variants: [] };
  const variants = (Array.isArray(data.variants) ? data.variants : [])
    .map(v => ({ sku: String(v?.sku || ''), costPrice: positive(v?.costPrice) }))
    .filter(v => v.sku && v.costPrice !== undefined);
  return { costPrice: positive(data.costPrice) ?? null, variants };
}

/** Cost values the admin entered on a product (and its variants, by SKU). */
export function extractCosts(product) {
  return {
    costPrice: firstCost(product) ?? null,
    variants: (Array.isArray(product?.variants) ? product.variants : []).flatMap(v => {
      const sku = String(v?.sku || '').trim();
      const cost = firstCost(v);
      return sku && cost !== undefined ? [{ sku, costPrice: cost }] : [];
    })
  };
}

/** Newer values win; variants are matched by SKU and kept to the product's current SKUs. */
export function combineCosts(base, update, currentSkus) {
  const keep = currentSkus ? new Set(currentSkus.map(sku => String(sku).toLowerCase())) : null;
  const bySku = new Map((base?.variants || []).map(v => [v.sku.toLowerCase(), v]));
  for (const v of update.variants) bySku.set(v.sku.toLowerCase(), v);
  return {
    costPrice: update.costPrice ?? base?.costPrice ?? null,
    variants: [...bySku.values()].filter(v => !keep || keep.has(v.sku.toLowerCase()))
  };
}

/** A copy of the product with every purchase-rate field removed (product and variants). */
export function stripCosts(product) {
  if (!product || typeof product !== 'object') return product;
  const copy = { ...product };
  for (const field of COST_FIELDS) delete copy[field];
  if (Array.isArray(copy.variants)) {
    copy.variants = copy.variants.map(variant => {
      if (!variant || typeof variant !== 'object') return variant;
      const clean = { ...variant };
      for (const field of COST_FIELDS) delete clean[field];
      return clean;
    });
  }
  return copy;
}

/** True when a product document still carries any purchase rate on itself or a variant. */
export function hasCostFields(product) {
  if (!product || typeof product !== 'object') return false;
  const has = source => source && typeof source === 'object' && COST_FIELDS.some(field => field in source);
  return has(product) || (Array.isArray(product.variants) && product.variants.some(has));
}

/** Firestore update that removes the top-level cost fields (pass FieldValue from firebase-admin). */
export const deleteCostFields = FieldValue => Object.fromEntries(COST_FIELDS.map(field => [field, FieldValue.delete()]));
