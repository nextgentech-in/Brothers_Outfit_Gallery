// Search and link-preview support for a client-rendered shop:
//  - buildSitemap: sitemap.xml from the live catalog (every visible product + categories)
//  - renderProductHtml: the SPA's index.html with the product's own title, description,
//    image and canonical URL, so WhatsApp/Facebook/Google previews show the product.
import { isProductWebsiteVisible } from '../utils/productUtils.js';

export const SITE_ORIGIN = 'https://www.brothersoutfitgallery.com';

const STATIC_PAGES = [
  ['/', 'daily', '1.0'],
  ['/shop', 'daily', '0.9'],
  ['/new-arrivals', 'daily', '0.9'],
  ['/sale', 'daily', '0.8'],
  ['/accessories', 'weekly', '0.8'],
  ['/about', 'monthly', '0.5'],
  ['/shipping', 'monthly', '0.4'],
  ['/returns', 'monthly', '0.4'],
  ['/privacy', 'yearly', '0.3'],
  ['/terms', 'yearly', '0.3'],
];

// Category landing pages that stay listed even while temporarily out of stock.
export const CORE_CATEGORIES = [
  'Kurta', 'Kurta With Koti', 'Shirts', 'T-Shirts', 'Polo T-Shirts', 'FULL SLEEVE T SHIRT',
  'FULL SLEEVE POLO T SHIRT', 'DROP SHOULDER T SHIRT', 'Jeans', 'Trousers', 'Cargo Pants', 'Formal Pant', 'Track Pant', 'Pyjama',
  'Jackets', 'Undergarments', 'Socks', 'HANDKERCHIEF', 'GOGGLES', 'Perfumes', 'Attar', 'Deo',
  'Watches', 'Belts',
];

const escapeXml = value => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const escapeAttr = value => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function isoDate(value) {
  if (!value) return null;
  const raw = typeof value === 'object'
    ? (typeof value.toDate === 'function' ? value.toDate() : value._seconds ? new Date(value._seconds * 1000) : value.seconds ? new Date(value.seconds * 1000) : null)
    : new Date(value);
  return raw instanceof Date && !Number.isNaN(raw.getTime()) ? raw.toISOString().slice(0, 10) : null;
}

const encodeCategory = name => encodeURIComponent(name);

export function isListedProduct(product) {
  return Boolean(product?.slug) && isProductWebsiteVisible(product) && product.isDemo !== true && product.isSample !== true;
}

export function buildSitemap(products = [], { origin = SITE_ORIGIN, today = new Date().toISOString().slice(0, 10) } = {}) {
  const entries = STATIC_PAGES.map(([path, changefreq, priority]) => ({ loc: `${origin}${path}`, lastmod: today, changefreq, priority }));

  const seen = new Set();
  const categories = [];
  const addCategory = name => {
    const label = String(name || '').trim();
    const key = label.toUpperCase();
    if (!label || seen.has(key)) return;
    seen.add(key);
    categories.push(label);
  };
  CORE_CATEGORIES.forEach(addCategory);
  const listed = products.filter(isListedProduct);
  listed.forEach(product => addCategory(product.category || product.categoryId));
  for (const name of categories) {
    entries.push({ loc: `${origin}/shop?category=${encodeCategory(name)}`, lastmod: today, changefreq: 'weekly', priority: '0.7' });
  }

  const slugs = new Set();
  for (const product of listed) {
    if (slugs.has(product.slug)) continue;
    slugs.add(product.slug);
    entries.push({
      loc: `${origin}/product/${encodeURIComponent(product.slug)}`,
      lastmod: isoDate(product.updatedAt) || isoDate(product.createdAt) || today,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  const body = entries.map(e => `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

function productImage(product) {
  const candidates = [product.thumbnailUrl, product.image, ...(Array.isArray(product.images) ? product.images : [])];
  for (const item of candidates) {
    const url = typeof item === 'string' ? item : item?.url;
    if (typeof url === 'string' && /^https:\/\//.test(url)) return url;
  }
  return `${SITE_ORIGIN}/images/brothers-storefront.jpg`;
}

function plainText(value, max) {
  const text = String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** The product's preview fields: title, description, image, canonical URL. */
export function productMeta(product, { origin = SITE_ORIGIN } = {}) {
  const name = plainText(product.name, 90) || 'Product';
  const price = Number(product.salePrice ?? product.price);
  const priceText = Number.isFinite(price) && price > 0 ? ` – ₹${Math.round(price).toLocaleString('en-IN')}` : '';
  const description = plainText(product.shortDescription || product.description, 160)
    || `Shop ${name} at Brother’s Outfit Gallery, Himatnagar. Free delivery on orders over ₹999.`;
  return {
    title: `${name}${priceText} | Brother’s Outfit Gallery`,
    description,
    image: productImage(product),
    url: `${origin}/product/${encodeURIComponent(product.slug || product.id)}`,
  };
}

/** index.html with the product's title, description, canonical URL and preview tags. */
export function renderProductHtml(indexHtml, product, options = {}) {
  const meta = productMeta(product, options);
  const title = escapeAttr(meta.title);
  const description = escapeAttr(meta.description);
  const image = escapeAttr(meta.image);
  const url = escapeAttr(meta.url);
  const setMeta = (html, attr, key, value) => {
    const pattern = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*/?>`);
    const tag = `<meta ${attr}="${key}" content="${value}" />`;
    return pattern.test(html) ? html.replace(pattern, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
  };
  let html = indexHtml.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}" />`);
  html = setMeta(html, 'name', 'description', description);
  html = setMeta(html, 'property', 'og:type', 'product');
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:description', description);
  html = setMeta(html, 'property', 'og:image', image);
  html = setMeta(html, 'property', 'og:url', url);
  html = setMeta(html, 'name', 'twitter:title', title);
  html = setMeta(html, 'name', 'twitter:description', description);
  html = setMeta(html, 'name', 'twitter:image', image);
  return html;
}
