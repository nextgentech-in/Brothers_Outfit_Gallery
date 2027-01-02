// Colour options and swatch styles shared by the product page and product cards,
// so both always show the same colours in the same order.
import { normalizeToStandardColor } from '../data/colorMaster.js';
import { getAvailableStock } from './productUtils.js';

const COLOR_SWATCHES = [
  ['black', '#111111'], ['white', '#f8fafc'], ['grey', '#9ca3af'], ['gray', '#9ca3af'],
  ['maroon', '#7f1d1d'], ['marron', '#7f1d1d'], ['brown', '#8b5e3c'], ['beige', '#d6c3a1'],
  ['khaki', '#b6a26d'], ['pink', '#d58a91'], ['purple', '#77608e'], ['blue', '#35679b'],
  ['green', '#259b4a'], ['olive', '#667a36'], ['yellow', '#d5a321'], ['red', '#bd3f3f'],
  ['orange', '#d96f29'], ['navy', '#173c6b'], ['cyan', '#59d5de'], ['rani', '#C41242']
];

const PLACEHOLDER_COLORS = new Set(['all', 'general', 'all colors', 'standard', 'default']);

/** Inline style that paints a colour dot: saved hex, the colour master, or a name-based guess. */
export function getColorSwatchStyle({ name, hex }) {
  if (hex && /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(String(hex).trim())) {
    return { backgroundColor: String(hex).trim() };
  }

  const standard = normalizeToStandardColor(name);
  if (standard && standard.hex) {
    return { backgroundColor: standard.hex };
  }

  const normalizedName = String(name || '').toLowerCase();
  const colors = [...new Set(
    COLOR_SWATCHES
      .filter(([keyword]) => normalizedName.includes(keyword))
      .map(([, color]) => color)
  )];

  if (colors.length > 1) {
    return { backgroundImage: `linear-gradient(135deg, ${colors.join(', ')})` };
  }

  return { backgroundColor: colors[0] || '#9ca3af' };
}

/** Every distinct colour on the product: its colour list first, then colours tagged on photos. */
export function getProductColorOptions(product) {
  const list = [];
  const add = (name, hex) => {
    const clean = String(name || '').trim();
    if (!clean || PLACEHOLDER_COLORS.has(clean.toLowerCase())) return;
    if (!list.some(item => item.name.toLowerCase() === clean.toLowerCase())) list.push({ name: clean, hex: hex || null });
  };
  if (Array.isArray(product?.colors)) {
    product.colors.forEach(c => add(typeof c === 'object' && c !== null ? c.name : c, typeof c === 'object' && c !== null ? c.hex : null));
  }
  if (Array.isArray(product?.images)) {
    product.images.forEach(img => { if (img && typeof img === 'object' && img.color) add(img.color, null); });
  }
  return list;
}

/** Colours a customer can buy now: a colour whose sizes are all sold out is left out. */
export function getInStockColorOptions(product, options = getProductColorOptions(product)) {
  if (!Array.isArray(product?.variants) || product.variants.length === 0) return options;
  return options.filter(col => {
    const colName = col.name.toLowerCase();
    const colVariants = product.variants.filter(v => {
      const vCol = String(v.color || '').trim().toLowerCase();
      return vCol === colName || vCol === 'standard' || vCol === 'default';
    });
    return colVariants.length === 0 || colVariants.some(v => getAvailableStock(v) > 0);
  });
}
