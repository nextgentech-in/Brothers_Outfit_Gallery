import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_PRODUCT_DETAILS,
  resolveProductDetailRows,
  sanitizeProductDetails,
} from '../src/utils/productUtils.js';

test('resolveProductDetailRows keeps existing default details when custom details are not enabled', () => {
  const rows = resolveProductDetailRows({
    gsl: '220 GSM Cotton',
    subCategory: 'CLASSIC POLO',
  });

  assert.deepEqual(rows, [
    { label: 'GSL', value: '220 GSM Cotton' },
    { label: 'Type', value: 'CLASSIC POLO' },
    { label: 'Fabric', value: DEFAULT_PRODUCT_DETAILS.fabric },
    { label: 'Fit', value: DEFAULT_PRODUCT_DETAILS.fit },
    { label: 'Pattern', value: DEFAULT_PRODUCT_DETAILS.pattern },
    { label: 'Country of Origin', value: DEFAULT_PRODUCT_DETAILS.countryOfOrigin },
  ]);
});

test('resolveProductDetailRows renders custom product details and omits cleared fields', () => {
  const rows = resolveProductDetailRows({
    subCategory: 'COTTON',
    productDetails: {
      useCustom: true,
      fabric: '100% Combed Cotton',
      fit: '',
      pattern: 'Checkered',
      countryOfOrigin: 'India',
      customLines: ['Pack Size: Pack of 3', 'Gentle machine wash'],
    },
  });

  assert.deepEqual(rows, [
    { label: 'Type', value: 'COTTON' },
    { label: 'Fabric', value: '100% Combed Cotton' },
    { label: 'Pattern', value: 'Checkered' },
    { label: 'Country of Origin', value: 'India' },
    { label: 'Pack Size', value: 'Pack of 3' },
    { label: '', value: 'Gentle machine wash' },
  ]);
});

test('resolveProductDetailRows falls back to defaults if custom mode has all blank fields', () => {
  const rows = resolveProductDetailRows({
    productDetails: sanitizeProductDetails({
      useCustom: true,
      fabric: '   ',
      fit: '',
      pattern: '',
      countryOfOrigin: '',
      customLines: ['  '],
    }),
  });

  assert.deepEqual(rows, [
    { label: 'Fabric', value: DEFAULT_PRODUCT_DETAILS.fabric },
    { label: 'Fit', value: DEFAULT_PRODUCT_DETAILS.fit },
    { label: 'Pattern', value: DEFAULT_PRODUCT_DETAILS.pattern },
    { label: 'Country of Origin', value: DEFAULT_PRODUCT_DETAILS.countryOfOrigin },
  ]);
});
