import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyRow, fromRows, normalizeGuide, sizeStock, suggestSize, toNumber, toRows, visibleGuide } from '../src/lib/sizeGuide.js';
import { dictionary } from '../src/i18n/dictionary.js';

const S = (name, h, w, chest) => ({ name, height: h, weight: w, ...(chest ? { chest } : {}) });
const chart = [S('S', [155, 165], [45, 55], [84, 90]), S('M', [165, 175], [56, 68], [91, 98]), S('L', [175, 185], [69, 82], [99, 106])];
const V = (color, size, is_available = true) => ({ color, size, is_available });

test('numbers accept Arabic digits and decimal commas, reject junk', () => {
  assert.equal(toNumber('١٧٥'), 175);
  assert.equal(toNumber('62,5'), 62.5);
  for (const bad of ['', 'abc', '-5', '1e3', '12..3']) assert.equal(toNumber(bad), null);
});

test('admin rows: validation and round trip', () => {
  assert.equal(fromRows([], true).error, 'noSizes');
  assert.deepEqual(fromRows([], false), { sizes: [] });
  assert.equal(fromRows([emptyRow('M')], true).error, 'required');
  assert.deepEqual(fromRows(toRows(chart), true).sizes, chart);
  assert.equal(fromRows(toRows([chart[0], chart[0]]), true).error, 'dup');
  assert.equal(fromRows([{ ...toRows(chart)[0], heightMin: '180' }], true).error, 'range');
  assert.equal(fromRows([{ ...toRows(chart)[0], waistMin: '70' }], true).error, 'range');
});

test('stored data is sanitised; a disabled or empty guide stays hidden', () => {
  assert.equal(visibleGuide(null), null);
  assert.equal(visibleGuide({ enabled: false, sizes: chart }), null);
  assert.equal(visibleGuide({ enabled: true, sizes: [] }), null);
  assert.deepEqual(visibleGuide({ enabled: true, image: 'p1/guide-a.webp', sizes: [] }).sizes, []);
  assert.deepEqual(fromRows([], true, true), { sizes: [] });
  const g = normalizeGuide({ enabled: true, image: 'https://evil.example/x.png', sizes: [...chart, { name: 'm' }, { name: '' }] });
  assert.equal(g.image, null);
  assert.equal(g.sizes.length, 3);
});

test('suggestion: inside, between, and outside the chart', () => {
  assert.deepEqual(suggestSize(chart, { height: 170, weight: 62 }), { status: 'exact', size: 'M', available: true, alternative: null });
  assert.equal(suggestSize(chart, { height: 186, weight: 84 }).status, 'close');
  assert.equal(suggestSize(chart, { height: 210, weight: 130 }).status, 'none');
});

test('optional girths refine the result', () => {
  const m = { height: 175, weight: 68.5 };
  assert.equal(suggestSize(chart, { ...m, chest: 93 }).size, 'M');
  assert.equal(suggestSize(chart, { ...m, chest: 103 }).size, 'L');
});

test('stock follows the chosen colour and never hides the ideal size', () => {
  const vs = [V('red', 'S'), V('red', 'M', false), V('red', 'L'), V('blue', 'M')];
  const m = { height: 173, weight: 66 };
  const red = suggestSize(chart, m, sizeStock(vs, 'red'));
  assert.equal(red.size, 'M');
  assert.equal(red.available, false);
  assert.deepEqual(red.alternative, { size: 'L', fit: 'looser' });
  assert.equal(suggestSize(chart, m, sizeStock(vs, 'blue')).available, true);
  assert.equal(suggestSize(chart, m, sizeStock(vs, null)).available, true);
  assert.equal(sizeStock([V('red', '')], 'red'), null);
});

test('size guide strings exist in both languages', () => {
  const keys = (l) => Object.keys(dictionary[l]).filter((k) => /(^|\.)sg\./.test(k)).sort();
  assert.ok(keys('ar').length > 30);
  assert.deepEqual(keys('ar'), keys('fr'));
});
