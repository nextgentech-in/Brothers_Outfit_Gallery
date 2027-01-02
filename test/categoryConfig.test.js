import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { isClothingProduct } from '../src/utils/productUtils.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('new clothing and accessory categories classify correctly for size selection', () => {
  assert.equal(isClothingProduct({ category: 'FULL SLEEVE T SHIRT', name: 'Cotton Full Sleeve Tee' }), true);
  assert.equal(isClothingProduct({ category: 'FULL SLEEVE POLO T SHIRT', name: 'Classic Pique Full Sleeve Polo' }), true);
  assert.equal(isClothingProduct({ category: 'HANDKERCHIEF', name: 'Pure Cotton Handkerchief Pack' }), false);
  assert.equal(isClothingProduct({ category: 'Belts', name: 'Leather Belt' }), false);
  assert.equal(isClothingProduct({ category: 'Wallets', name: 'Bifold Wallet' }), false);
  assert.equal(isClothingProduct({ category: 'Sunglasses', name: 'Aviator Sunglasses' }), false);
  assert.equal(isClothingProduct({ category: 'Goggles', name: 'Riding Goggles' }), false);
  assert.equal(isClothingProduct({ category: 'Caps', name: 'Baseball Cap' }), false);
});

test('home ShopByCategory excludes the 8 removed categories and includes the 3 uppercase categories', () => {
  const homeCategories = fs.readFileSync(path.join(ROOT, 'src/components/ShopByCategory.jsx'), 'utf8');

  for (const added of ['FULL SLEEVE T SHIRT', 'FULL SLEEVE POLO T SHIRT', 'HANDKERCHIEF', 'GOGGLES']) {
    assert.equal(homeCategories.includes(added), true, `ShopByCategory.jsx should include ${added}`);
  }
  for (const relImg of [
    'public/images/category-rail/full-sleeve-tshirt-cutout.webp',
    'public/images/category-rail/full-sleeve-polo-tshirt-cutout.webp',
    'public/images/category-rail/sunglasses-cutout.webp',
  ]) {
    const webPath = `/${relImg.replace(/^public\//, '')}`;
    assert.equal(homeCategories.includes(webPath), true, `ShopByCategory.jsx should reference ${webPath}`);
    const fullImgPath = path.join(ROOT, relImg);
    assert.equal(fs.existsSync(fullImgPath), true, `${relImg} should exist`);
    const header = fs.readFileSync(fullImgPath);
    assert.equal(header.toString('ascii', 0, 4), 'RIFF', `${relImg} should be a WebP file`);
    assert.equal(header.toString('ascii', 8, 12), 'WEBP', `${relImg} should be a WebP file`);
    // Transparent cutouts: lossless (VP8L) or extended (VP8X) with the alpha flag set.
    const chunk = header.toString('ascii', 12, 16);
    assert.ok(chunk === 'VP8L' || (chunk === 'VP8X' && (header[20] & 0x10)), `${relImg} should keep alpha transparency`);
    assert.ok(header.length < 120 * 1024, `${relImg} should stay under 120 KB`);
  }
  for (const removed of ['Jackets', 'Hoodies', 'Shorts', 'Slippers', 'Wallets', 'Belts', 'Sunglasses', 'Caps']) {
    const quotedRegex = new RegExp(`['"]?${removed}['"]?\\s*[:,]`);
    assert.equal(quotedRegex.test(homeCategories), false, `ShopByCategory.jsx should not include ${removed}`);
  }
});

test('accessories, shop, admin, and sitemap preserve existing categories and include the new uppercase categories', async () => {
  const filesWithAllThree = [
    'src/pages/ShopPage.jsx',
    'src/pages/admin/productFormConfig.js',
    'src/pages/admin/AdminHomepage.jsx',
    'src/pages/admin/AdminSettings.jsx',
  ];

  for (const relPath of filesWithAllThree) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    for (const added of ['FULL SLEEVE T SHIRT', 'FULL SLEEVE POLO T SHIRT', 'HANDKERCHIEF']) {
      assert.equal(content.includes(added), true, `${relPath} should include ${added}`);
    }
    for (const kept of ['Jackets', 'Hoodies', 'Shorts', 'Slippers', 'Wallets', 'Belts', 'Sunglasses', 'Caps', 'Goggles']) {
      assert.equal(new RegExp(`['"]${kept}['"]`, 'i').test(content), true, `${relPath} should retain ${kept}`);
    }
  }

  const accessories = fs.readFileSync(path.join(ROOT, 'src/pages/AccessoriesPage.jsx'), 'utf8');
  for (const acc of ['Watches', 'Belts', 'Sunglasses', 'Goggles', 'Wallets', 'Caps', 'HANDKERCHIEF', 'Perfumes', 'ATTAR']) {
    assert.equal(new RegExp(`id:\\s*'${acc}'`).test(accessories), true, `AccessoriesPage.jsx should include ${acc}`);
  }
  assert.equal(accessories.includes("label: 'ATTAR'"), true, 'AccessoriesPage.jsx should display ATTAR in capitals');

  const { buildSitemap } = await import('../src/server/seo.js');
  const sitemap = buildSitemap([]);
  assert.equal(sitemap.includes('FULL%20SLEEVE%20T%20SHIRT'), true);
  assert.equal(sitemap.includes('FULL%20SLEEVE%20POLO%20T%20SHIRT'), true);
  assert.equal(sitemap.includes('HANDKERCHIEF'), true);
  assert.equal(sitemap.includes('category=Jackets'), true);
  assert.equal(sitemap.includes('category=Belts'), true);
});

test('Kurta category excludes Kurta With Koti products and KOTI KURTA subcategory', () => {
  const shopPage = fs.readFileSync(path.join(ROOT, 'src/pages/ShopPage.jsx'), 'utf8');
  const formConfig = fs.readFileSync(path.join(ROOT, 'src/pages/admin/productFormConfig.js'), 'utf8');

  const shopSubsSection = shopPage.match(/SUB_CATEGORIES\s*=\s*\{[\s\S]*?'KURTA':\s*\[([^\]]+)\]/);
  assert.ok(shopSubsSection, 'ShopPage.jsx should define KURTA subcategories');
  assert.equal(shopSubsSection[1].includes('KOTI KURTA'), false, 'ShopPage KURTA subcategories should exclude KOTI KURTA');

  const formSubsSection = formConfig.match(/SUB_CATEGORY_MAP\s*=\s*\{[\s\S]*?'KURTA':\s*\[([^\]]+)\]/);
  assert.ok(formSubsSection, 'productFormConfig.js should define KURTA subcategories');
  assert.equal(formSubsSection[1].includes('KOTI KURTA'), false, 'productFormConfig KURTA subcategories should exclude KOTI KURTA');

  const kurtaFilterMatch = shopPage.match(/if \(catLower === 'kurta'\) \{([\s\S]*?)\r?\n        \}/);
  assert.ok(kurtaFilterMatch, 'ShopPage.jsx should have kurta category filter');
  const kurtaFilterBody = kurtaFilterMatch[1];

  // Evaluate the exact filter expression against representative products.
  const matchesKurta = new Function(
    'pCat', 'pCatId', 'pSub',
    kurtaFilterBody
  );
  assert.equal(matchesKurta('kurta', 'kurta', 'lakhnavi kurta'), true);
  assert.equal(matchesKurta('kurta', 'kurta', ''), true);
  assert.equal(matchesKurta('ethnic wear', 'ethnic wear', 'plain kurta'), true);
  assert.equal(matchesKurta('kurta with koti', 'kurta with koti', 'koti kurta'), false);
  assert.equal(matchesKurta('kurta with koti', 'kurta with koti', 'festive kurta set'), false);
  assert.equal(matchesKurta('kurta with koti', 'kurta with koti', 'nehru jacket set'), false);
  assert.equal(matchesKurta('kurta', 'kurta', 'koti kurta'), false);
  assert.equal(matchesKurta('ethnic wear', 'ethnic wear', 'koti kurta'), false);
});

test('Cargo Pants category replaces Pant across storefront, shop, admin, sitemap, and has a transparent WebP cutout', async () => {
  assert.equal(isClothingProduct({ category: 'CARGO PANTS', name: 'Cotton Utility Cargo Pants' }), true);

  const homeCategories = fs.readFileSync(path.join(ROOT, 'src/components/ShopByCategory.jsx'), 'utf8');
  assert.equal(homeCategories.includes("'Cargo Pants'"), true, 'ShopByCategory.jsx should include Cargo Pants');
  assert.equal(homeCategories.includes('/images/category-rail/cargo-pants-cutout.webp'), true, 'ShopByCategory.jsx should reference cargo-pants-cutout.webp');
  assert.equal(/'pant'/i.test(homeCategories), false, 'ShopByCategory.jsx should not include Pant');

  const cargoImgPath = path.join(ROOT, 'public/images/category-rail/cargo-pants-cutout.webp');
  assert.equal(fs.existsSync(cargoImgPath), true, 'cargo-pants-cutout.webp should exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'public/images/category-rail/pant-cutout.webp')), false, 'pant-cutout.webp should be removed');
  const header = fs.readFileSync(cargoImgPath);
  assert.equal(header.toString('ascii', 0, 4), 'RIFF');
  assert.equal(header.toString('ascii', 8, 12), 'WEBP');
  const chunk = header.toString('ascii', 12, 16);
  assert.ok(chunk === 'VP8L' || (chunk === 'VP8X' && (header[20] & 0x10)), 'cargo-pants-cutout.webp should keep alpha transparency');
  assert.ok(header.length < 120 * 1024, 'cargo-pants-cutout.webp should stay under 120 KB');

  for (const relPath of [
    'src/pages/ShopPage.jsx',
    'src/pages/admin/productFormConfig.js',
    'src/pages/admin/AdminHomepage.jsx',
    'src/pages/admin/AdminSettings.jsx',
  ]) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    assert.equal(/'cargo pants'/i.test(content), true, `${relPath} should include Cargo Pants`);
  }

  const { buildSitemap } = await import('../src/server/seo.js');
  assert.equal(buildSitemap([]).includes('category=Cargo%20Pants'), true);
});

test('DROP SHOULDER T SHIRT category is included across storefront, shop, admin, sitemap, and has a transparent WebP cutout', async () => {
  assert.equal(isClothingProduct({ category: 'DROP SHOULDER T SHIRT', name: 'Heavyweight Washed Drop Shoulder Tee' }), true);

  const homeCategories = fs.readFileSync(path.join(ROOT, 'src/components/ShopByCategory.jsx'), 'utf8');
  assert.equal(homeCategories.includes("'DROP SHOULDER T SHIRT'"), true, 'ShopByCategory.jsx should include DROP SHOULDER T SHIRT');
  assert.equal(homeCategories.includes('/images/category-rail/drop-shoulder-tshirt-cutout.webp'), true, 'ShopByCategory.jsx should reference drop-shoulder-tshirt-cutout.webp');

  const imgPath = path.join(ROOT, 'public/images/category-rail/drop-shoulder-tshirt-cutout.webp');
  assert.equal(fs.existsSync(imgPath), true, 'drop-shoulder-tshirt-cutout.webp should exist');
  const header = fs.readFileSync(imgPath);
  assert.equal(header.toString('ascii', 0, 4), 'RIFF');
  assert.equal(header.toString('ascii', 8, 12), 'WEBP');
  const chunk = header.toString('ascii', 12, 16);
  assert.ok(chunk === 'VP8L' || (chunk === 'VP8X' && (header[20] & 0x10)), 'drop-shoulder-tshirt-cutout.webp should keep alpha transparency');
  assert.ok(header.length < 120 * 1024, 'drop-shoulder-tshirt-cutout.webp should stay under 120 KB');

  for (const relPath of [
    'src/pages/ShopPage.jsx',
    'src/pages/admin/productFormConfig.js',
    'src/pages/admin/AdminHomepage.jsx',
    'src/pages/admin/AdminSettings.jsx',
  ]) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    assert.equal(content.includes("'DROP SHOULDER T SHIRT'"), true, `${relPath} should include DROP SHOULDER T SHIRT`);
  }

  const { buildSitemap } = await import('../src/server/seo.js');
  assert.equal(buildSitemap([]).includes('DROP%20SHOULDER%20T%20SHIRT'), true);
});

