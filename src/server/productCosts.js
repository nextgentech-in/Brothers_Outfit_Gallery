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
