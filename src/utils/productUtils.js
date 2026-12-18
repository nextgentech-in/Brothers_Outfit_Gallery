/**
 * Helper function to determine if a product belongs to Clothing/Apparel category
 * requiring mandatory size selection (S, M, L, XL, etc.) versus Accessories/Non-Apparel
 * where size selection is optional/automatic.
 * 
 * @param {Object} product 
 * @returns {boolean}
 */
export function isClothingProduct(product) {
  if (!product) return true;

  const category = (product.categoryId || product.category || '').toLowerCase();
  const name = (product.name || '').toLowerCase();

  // Non-clothing category keywords (Accessories, Watches, Belts, Sunglasses, Goggles, Wallets, Handkerchiefs, Perfumes, Attar, Deo, Slippers, Socks, Bags, Caps)
  const nonClothingKeywords = [
    'accessori', 'watch', 'belt', 'cap', 'sunglass', 'wallet', 'handkerchief', 'hanky',
    'perfume', 'attar', 'deo', 'bag', 'jewel', 'goggle', 'fragrance', 'tie', 'slipper', 'sock'
  ];

  const isNonClothingCategory = nonClothingKeywords.some(k => category.includes(k) || name.includes(k));
  if (isNonClothingCategory) {
    return false;
  }

  // Clothing category keywords
  const clothingKeywords = [
    'shirt', 't-shirt', 'polo', 'tee', 'pant', 'jean', 'jacket', 'hoodie',
    'sweatshirt', 'dress', 'cloth', 'wear', 'short', 'suit', 'kurta', 'koti',
    'pajama', 'pyjama', 'undergarment', 'underwear', 'trunk', 'brief',
    'top', 'bottom', 'oversized', 'trouser', 'denim', 'blazer'
  ];

  const isClothing = clothingKeywords.some(k => category.includes(k) || name.includes(k));
  if (isClothing) return true;

  // Check if product variants / sizes contain standard apparel sizes (S, M, L, XL, XXL, etc.)
  const sizes = product.variants?.length > 0
    ? product.variants.map(v => v.size)
    : (product.sizes || []);

  const standardApparelSizes = ['S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', 'XS'];
  const hasApparelSizes = sizes.some(s => standardApparelSizes.includes(String(s).toUpperCase()));

  return hasApparelSizes;
}

const LETTER_SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL', '6XL'];

/**
 * Sort sizes into a natural order so every card/page shows them consistently:
 * letter sizes (XS → 5XL), then numeric sizes ascending (28, 30 … 44, 95cm),
 * then anything else (e.g. "Free Size") in its original order.
 * @param {string[]} sizes
 * @returns {string[]}
 */
export function sortSizes(sizes) {
  const rank = (size) => {
    const upper = String(size).trim().toUpperCase();
    const letterIdx = LETTER_SIZE_ORDER.indexOf(upper);
    if (letterIdx !== -1) return [0, letterIdx];
    const num = parseFloat(upper);
    if (!isNaN(num)) return [1, num];
    return [2, 0];
  };
  return sizes
    .map((size, index) => ({ size, index, r: rank(size) }))
    .sort((a, b) => (a.r[0] - b.r[0]) || (a.r[1] - b.r[1]) || (a.index - b.index))
    .map(({ size }) => size);
}

/**
 * Extract all in-stock available sizes from a product.
 * Returns only sizes that currently have stock > 0.
 * If targetColor is supplied, checks variants for that specific color.
 * If no targetColor is supplied, checks if ANY in-stock variant exists for that size.
 *
 * @param {Object} product
 * @param {string|null} targetColor
 * @returns {string[]}
 */
export function getAvailableProductSizes(product, targetColor = null) {
  if (!product) return [];
  if (product.active === false || product.isDeleted === true) return [];

  const totalStock = getAvailableStock(product);
  if (!isNaN(totalStock) && totalStock <= 0) return [];

  // 1. If product has variants, evaluate variant-level inventory
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const cleanColor = (targetColor && targetColor !== 'All') ? String(targetColor).trim().toLowerCase() : null;

    // Collect unique sizes that have at least one in-stock variant
    const inStockSizes = new Set();
    product.variants.forEach(v => {
      const vSize = String(v.size || '').trim();
      if (!vSize) return;

      const vStock = getAvailableStock(v);
      // Skip out-of-stock / discontinued sizes (stock <= 0)
      if (isNaN(vStock) || vStock <= 0) return;

      if (cleanColor) {
        const vCol = String(v.color || '').trim().toLowerCase();
        if (vCol === cleanColor || vCol === 'standard' || vCol === 'default' || !vCol) {
          inStockSizes.add(vSize);
        }
      } else {
        inStockSizes.add(vSize);
      }
    });

    return sortSizes(Array.from(inStockSizes));
  }

  // 2. If product has no variants, check if sizes array exists and product has positive stock
  if (Array.isArray(product.sizes) && product.sizes.length > 0) {
    if (!isNaN(totalStock) && totalStock <= 0) return [];
    return sortSizes(product.sizes
      .map(s => {
        if (typeof s === 'object' && s !== null) {
          // If size object has its own stock, check it
          const sStock = parseInt(s.stock ?? s.quantity ?? s.qty, 10);
          if (!isNaN(sStock) && sStock <= 0) return '';
          return s.size || s.name || '';
        }
        return String(s);
      })
      .map(s => String(s).trim())
      .filter(Boolean));
  }

  return [];
}

export function getAvailableStock(item) {
  const onHand = parseInt(item?.stock ?? item?.quantity ?? item?.qty, 10);
  const reserved = parseInt(item?.reserved ?? 0, 10);
  return Math.max(0, (Number.isFinite(onHand) ? onHand : 0) - (Number.isFinite(reserved) ? reserved : 0));
}

/**
 * Extract all available sizes from a product in a normalized string array
 * @param {Object} product
 * @param {boolean} inStockOnly
 * @returns {string[]}
 */
export function getProductSizes(product, inStockOnly = false) {
  if (!product) return [];
  if (inStockOnly) {
    return getAvailableProductSizes(product);
  }
  const fromSizes = Array.isArray(product.sizes)
    ? product.sizes.map(s => (typeof s === 'object' && s !== null) ? (s.size || s.name || '') : String(s))
    : [];
  const fromVariants = Array.isArray(product.variants)
    ? product.variants.map(v => v.size || '')
    : [];
  return sortSizes([...new Set([...fromSizes, ...fromVariants]
    .map(s => String(s).trim())
    .filter(Boolean))]);
}

/**
 * Extract all available color names from a product in a normalized string array
 * @param {Object} product
 * @returns {string[]}
 */
export function getProductColors(product) {
  if (!product) return [];
  const fromColors = Array.isArray(product.colors)
    ? product.colors.map(c => (typeof c === 'object' && c !== null ? (c.name || c.color || '') : String(c)))
    : [];
  const fromVariants = Array.isArray(product.variants)
    ? product.variants.map(v => v.color || '')
    : [];
  return [...new Set([...fromColors, ...fromVariants])]
    .map(c => String(c).trim())
    .filter(Boolean);
}

export const PRODUCT_DISPLAY_MODE = {
  POS_ONLY: 'POS_ONLY',
  POS_AND_WEBSITE: 'POS_AND_WEBSITE'
};

/**
 * Determine product channel display mode while keeping legacy products backward-compatible.
 */
export function getProductDisplayMode(product) {
  if (!product) return PRODUCT_DISPLAY_MODE.POS_ONLY;
  const rawMode = String(product.displayMode || '').trim().toUpperCase();
  if (rawMode === PRODUCT_DISPLAY_MODE.POS_ONLY) return PRODUCT_DISPLAY_MODE.POS_ONLY;
  if (rawMode === PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE) return PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE;
  if (product.websiteVisible === false || product.website_visible === false || product.posOnly === true) {
    return PRODUCT_DISPLAY_MODE.POS_ONLY;
  }
  return PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE;
}

/**
 * Independent POS eligibility check. A product hidden from the public website stays active in POS.
 */
export function isProductPosEnabled(product) {
  if (!product || product.isDeleted === true) return false;
  if (product.posEnabled === false || product.pos_enabled === false) return false;
  return product.active !== false;
}

/**
 * Independent public website visibility check.
 * Legacy products without explicit websiteVisible flags remain visible as before.
 */
export function isProductWebsiteVisible(product) {
  if (!product || product.isDeleted === true || product.active === false) return false;
  if (typeof product.websiteVisible === 'boolean') return product.websiteVisible;
  if (typeof product.website_visible === 'boolean') return product.website_visible;
  if (product.posOnly === true || String(product.displayMode || '').trim().toUpperCase() === PRODUCT_DISPLAY_MODE.POS_ONLY) {
    return false;
  }
  return true;
}

export function hasProductImages(product) {
  if (!product) return false;
  if (typeof product.thumbnailUrl === 'string' && product.thumbnailUrl.trim()) return true;
  if (typeof product.image === 'string' && product.image.trim()) return true;
  if (Array.isArray(product.images)) {
    return product.images.some(img => {
      if (typeof img === 'string') return Boolean(img.trim());
      return Boolean(img && typeof img.url === 'string' && img.url.trim());
    });
  }
  return false;
}

/**
 * Check required website publishing fields before a product becomes publicly visible.
 */
export function getMissingWebsitePublishFields(product, { requireDescription = false, hasImagesOverride = null } = {}) {
  const missing = [];
  if (!String(product?.name || '').trim()) missing.push('Product Name');
  const category = String(product?.categoryId || product?.category || '').trim();
  if (!category) missing.push('Website Category');

  const mrp = Number(product?.mrp ?? product?.compareAtPrice);
  const salePrice = Number(product?.salePrice ?? product?.price);
  const costPrice = Number(product?.costPrice ?? product?.cost_price ?? product?.purchasePrice);
  if (!Number.isFinite(mrp) || mrp <= 0) missing.push('MRP');
  if (!Number.isFinite(salePrice) || salePrice <= 0) missing.push('Sale Price');
  else if (Number.isFinite(mrp) && mrp > 0 && salePrice > mrp) missing.push('Valid Sale Price (<= MRP)');
  if (!Number.isFinite(costPrice) || costPrice <= 0) missing.push('Purchase Rate');

  const hasImgs = typeof hasImagesOverride === 'boolean' ? hasImagesOverride : hasProductImages(product);
  if (!hasImgs) missing.push('Product Images');

  if (requireDescription) {
    const desc = String(product?.shortDescription || product?.description || '').trim();
    if (!desc) missing.push('Product Description');
  }
  return missing;
}

export const DEFAULT_PRODUCT_DETAILS = {
  fabric: '100% Premium Material',
  fit: 'Modern Classic',
  pattern: 'Solid',
  countryOfOrigin: 'India',
};

export const EMPTY_PRODUCT_DETAILS = {
  useCustom: false,
  fabric: '',
  fit: '',
  pattern: '',
  countryOfOrigin: '',
  customLines: [],
};

/**
 * Normalize admin-entered product details for storage and form state.
 */
export function sanitizeProductDetails(raw) {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_PRODUCT_DETAILS };
  const useCustom = Boolean(raw.useCustom);
  const fabric = String(raw.fabric ?? '').trim();
  const fit = String(raw.fit ?? '').trim();
  const pattern = String(raw.pattern ?? '').trim();
  const countryOfOrigin = String(raw.countryOfOrigin ?? '').trim();
  const customLines = Array.isArray(raw.customLines)
    ? raw.customLines.map(line => String(line || '').trim()).filter(Boolean)
    : String(raw.extraDetails ?? '')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);

  return {
    useCustom,
    fabric,
    fit,
    pattern,
    countryOfOrigin,
    customLines,
  };
}

/**
 * Resolve the list of rows displayed in the Product Details accordion.
 * Falls back to the standard storefront defaults unless custom details are enabled.
 */
export function resolveProductDetailRows(product) {
  const rows = [];
  if (product?.gsl) rows.push({ label: 'GSL', value: String(product.gsl).trim() });
  if (product?.subCategory) rows.push({ label: 'Type', value: String(product.subCategory).trim() });

  const details = sanitizeProductDetails(product?.productDetails);
  if (!details.useCustom) {
    rows.push(
      { label: 'Fabric', value: DEFAULT_PRODUCT_DETAILS.fabric },
      { label: 'Fit', value: DEFAULT_PRODUCT_DETAILS.fit },
      { label: 'Pattern', value: DEFAULT_PRODUCT_DETAILS.pattern },
      { label: 'Country of Origin', value: DEFAULT_PRODUCT_DETAILS.countryOfOrigin },
    );
    return rows;
  }

  const customRows = [];
  if (details.fabric) customRows.push({ label: 'Fabric', value: details.fabric });
  if (details.fit) customRows.push({ label: 'Fit', value: details.fit });
  if (details.pattern) customRows.push({ label: 'Pattern', value: details.pattern });
  if (details.countryOfOrigin) customRows.push({ label: 'Country of Origin', value: details.countryOfOrigin });

  for (const line of details.customLines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const label = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      if (label && value) {
        customRows.push({ label, value });
        continue;
      }
    }
    customRows.push({ label: '', value: line });
  }

  if (customRows.length === 0 && rows.length === 0) {
    return [
      { label: 'Fabric', value: DEFAULT_PRODUCT_DETAILS.fabric },
      { label: 'Fit', value: DEFAULT_PRODUCT_DETAILS.fit },
      { label: 'Pattern', value: DEFAULT_PRODUCT_DETAILS.pattern },
      { label: 'Country of Origin', value: DEFAULT_PRODUCT_DETAILS.countryOfOrigin },
    ];
  }

  return [...rows, ...customRows];
}



