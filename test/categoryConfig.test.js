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
    'public/images/category-rail/full-sleeve-tshirt-cutout.png',
    'public/images/category-rail/full-sleeve-polo-tshirt-cutout.png',
    'public/images/category-rail/sunglasses-cutout.png',
  ]) {
    const webPath = `/${relImg.replace(/^public\//, '')}`;
    assert.equal(homeCategories.includes(webPath), true, `ShopByCategory.jsx should reference ${webPath}`);
    const fullImgPath = path.join(ROOT, relImg);
    assert.equal(fs.existsSync(fullImgPath), true, `${relImg} should exist`);
    const pngHeader = fs.readFileSync(fullImgPath);
    assert.equal(pngHeader[25], 6, `${relImg} should be an RGBA PNG with alpha transparency`);
  }
  for (const removed of ['Jackets', 'Hoodies', 'Shorts', 'Slippers', 'Wallets', 'Belts', 'Sunglasses', 'Caps']) {
    const quotedRegex = new RegExp(`['"]?${removed}['"]?\\s*[:,]`);
    assert.equal(quotedRegex.test(homeCategories), false, `ShopByCategory.jsx should not include ${removed}`);
  }
});

test('accessories, shop, admin, and sitemap preserve existing categories and include the new uppercase categories', () => {
  const filesWithAllThree = [
    'src/pages/ShopPage.jsx',
    'src/pages/admin/AdminProductForm.jsx',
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

  const sitemap = fs.readFileSync(path.join(ROOT, 'public/sitemap.xml'), 'utf8');
  assert.equal(sitemap.includes('FULL%20SLEEVE%20T%20SHIRT'), true);
  assert.equal(sitemap.includes('FULL%20SLEEVE%20POLO%20T%20SHIRT'), true);
  assert.equal(sitemap.includes('HANDKERCHIEF'), true);
  assert.equal(sitemap.includes('category=Jackets'), true);
  assert.equal(sitemap.includes('category=Belts'), true);
});
