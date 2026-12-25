import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSitemap, renderProductHtml, productMeta } from '../src/server/seo.js';

const shell = `<!doctype html><html><head>
    <title>Brother’s Outfit Gallery | Men's Clothing Store in Himatnagar</title>
    <meta name="description" content="Home description" />
    <link rel="canonical" href="https://www.brothersoutfitgallery.com/" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="Home" />
    <meta property="og:description" content="Home" />
    <meta property="og:image" content="https://www.brothersoutfitgallery.com/images/brothers-storefront.jpg" />
    <meta property="og:url" content="https://www.brothersoutfitgallery.com/" />
    <meta name="twitter:title" content="Home" />
    <meta name="twitter:description" content="Home" />
    <meta name="twitter:image" content="https://www.brothersoutfitgallery.com/images/brothers-storefront.jpg" />
  </head><body><div id="root"></div></body></html>`;

test('sitemap lists visible products and their categories, never hidden or POS-only ones', () => {
  const xml = buildSitemap([
    { id: 'a', slug: 'stay-wild-shirt', name: 'Stay Wild', category: 'SHIRTS', websiteVisible: true, updatedAt: '2026-12-01T10:00:00Z' },
    { id: 'b', slug: 'pos-only-item', name: 'Hidden', category: 'SECRET CAT', posOnly: true },
    { id: 'c', slug: 'deleted-item', name: 'Gone', category: 'Shirts', isDeleted: true },
    { id: 'd', slug: 'new-cat-item', name: 'Linen', category: 'Linen Sets', websiteVisible: true },
  ], { today: '2026-12-18' });
  assert.match(xml, /<loc>https:\/\/www\.brothersoutfitgallery\.com\/product\/stay-wild-shirt<\/loc>\s*<lastmod>2026-12-01<\/lastmod>/);
  assert.match(xml, /\/product\/new-cat-item</);
  assert.doesNotMatch(xml, /pos-only-item|deleted-item|SECRET/);
  assert.match(xml, /category=Linen%20Sets/);
  assert.match(xml, /category=GOGGLES/);
  assert.equal((xml.match(/category=Shirts/gi) || []).length, 1, 'categories are listed once, whatever their case');
  assert.equal((xml.match(/<url>/g) || []).length, (xml.match(/<\/url>/g) || []).length);
});

test('product pages get their own title, description, image and canonical URL', () => {
  const html = renderProductHtml(shell, {
    id: 'a', slug: 'stay-wild-shirt', name: 'Stay Wild Plain Shirt', salePrice: 1299,
    shortDescription: 'Soft cotton shirt.', images: [{ url: 'https://ik.imagekit.io/brothersoutfit/p/shirt.jpg' }],
  });
  assert.match(html, /<title>Stay Wild Plain Shirt – ₹1,299 \| Brother’s Outfit Gallery<\/title>/);
  assert.match(html, /<meta name="description" content="Soft cotton shirt\." \/>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/ik\.imagekit\.io\/brothersoutfit\/p\/shirt\.jpg" \/>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.brothersoutfitgallery\.com\/product\/stay-wild-shirt" \/>/);
  assert.match(html, /<meta property="og:type" content="product" \/>/);
  assert.equal((html.match(/<title>/g) || []).length, 1);
  assert.match(html, /<div id="root"><\/div>/);
});

test('product text is escaped so a product name cannot inject markup', () => {
  const html = renderProductHtml(shell, { slug: 'x', name: '"><script>alert(1)</script>', description: '<b>Bold</b> & "quoted"' });
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /content="Bold &amp; &quot;quoted&quot;"/);
  assert.equal(productMeta({ slug: 'y', name: 'Plain' }).image, 'https://www.brothersoutfitgallery.com/images/brothers-storefront.jpg');
});
