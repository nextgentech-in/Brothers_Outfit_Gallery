// Pure helper (no Firebase imports) so server tests and the admin UI share it.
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
