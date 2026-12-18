import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// SizeGuideModal.jsx imports React/CSS, so load just the pure helper from source.
const src = fs.readFileSync(new URL('../src/components/common/SizeGuideModal.jsx', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('export function pickInfoNotes'), src.indexOf('const normSize'));
const pickInfoNotes = new Function(`${body.replace('export ', '')}; return pickInfoNotes;`)();

const chart = { notes: [
  { title: 'Caps', match: /\bcaps?\b|\bhats?\b/ },
  { title: 'Sunglasses', match: /sunglass/ },
  { title: 'Goggles', match: /goggle/ },
  { title: 'Handkerchiefs', match: /handkerchief|hanky/ },
  { title: 'Watches', match: /watch/ },
] };
const titles = (c, n) => pickInfoNotes(chart, c, n).map((x) => x.title);

test('size guide shows only the note for the product category', () => {
  assert.deepEqual(titles('HANDKERCHIEF', 'Young Wings Handkerchief 0117'), ['Handkerchiefs']);
  assert.deepEqual(titles('GOGGLES', 'Riding Goggles'), ['Goggles']);
  assert.deepEqual(titles('Accessories', 'Analog Watch'), ['Watches']);
  assert.equal(titles('Accessories', 'Gift box').length, chart.notes.length);
});
