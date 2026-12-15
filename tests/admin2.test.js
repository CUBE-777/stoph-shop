import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  IMAGE_MAX_DIM, IMAGE_MIN_QUALITY, IMAGE_START_QUALITY, classifyImageType, formatBytes, isAlreadyOptimized, pickOutput, qualityLadder, savingPercent,
} from '../src/lib/imagePlan.js';
import { chartBars, fillDays, filterProducts, productAttention, reportKpis } from '../src/lib/adminStats.js';
import { fitWithin } from '../src/lib/shop.js';
import { dictionary } from '../src/i18n/dictionary.js';

test('image type classification: only jpeg/png/webp are storable, svg/gif are refused (never converted)', () => {
  assert.equal(classifyImageType('image/jpeg'), 'ok');
  assert.equal(classifyImageType('image/png'), 'ok');
  assert.equal(classifyImageType('image/webp'), 'ok');
  assert.equal(classifyImageType('image/svg+xml'), 'svg');
  assert.equal(classifyImageType('image/gif'), 'gif');
  assert.equal(classifyImageType('application/pdf'), 'unsupported');
  assert.equal(classifyImageType(''), 'unsupported');
});

test('quality ladder starts at 82% and never goes below the floor', () => {
  const l = qualityLadder();
  assert.equal(l[0], IMAGE_START_QUALITY);
  assert.equal(l[l.length - 1], IMAGE_MIN_QUALITY);
  assert.ok(l.every((q, i) => i === 0 || q < l[i - 1]));
});

test('dimensions: keeps aspect ratio, caps at 1600, never upscales', () => {
  assert.deepEqual(fitWithin(4000, 3000, IMAGE_MAX_DIM), { width: 1600, height: 1200 });
  assert.deepEqual(fitWithin(3000, 4000, IMAGE_MAX_DIM), { width: 1200, height: 1600 });
  assert.deepEqual(fitWithin(800, 600, IMAGE_MAX_DIM), { width: 800, height: 600 });
});

test('already-optimised WebP is not re-encoded; large WebP, JPEG and PNG are', () => {
  assert.equal(isAlreadyOptimized({ type: 'image/webp', size: 120 * 1024, width: 1200, height: 900 }), true);
  assert.equal(isAlreadyOptimized({ type: 'image/webp', size: 900 * 1024, width: 1200, height: 900 }), false);
  assert.equal(isAlreadyOptimized({ type: 'image/webp', size: 100 * 1024, width: 3000, height: 2000 }), false);
  assert.equal(isAlreadyOptimized({ type: 'image/jpeg', size: 50 * 1024, width: 800, height: 600 }), false);
});

test('output choice: keep the original only when re-encoding does not help and the original is within limits', () => {
  const orig = { originalSize: 100_000, originalType: 'image/jpeg', originalWithinLimits: true };
  assert.equal(pickOutput(orig, { type: 'image/webp', size: 60_000 }), 'candidate');
  assert.equal(pickOutput(orig, { type: 'image/webp', size: 100_000 }), 'original');
  assert.equal(pickOutput({ ...orig, originalWithinLimits: false }, { type: 'image/webp', size: 120_000 }), 'candidate');   // oversize original must be downscaled even if bytes grow
  assert.equal(pickOutput(orig, { type: 'image/png', size: 10 }), 'original');           // browser could not encode WebP
  assert.equal(pickOutput(orig, null), 'original');
});

test('size formatting and saving percentage', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(3.5 * 1024 * 1024), '3.5 MB');
  assert.equal(savingPercent(1000, 250), 75);
  assert.equal(savingPercent(1000, 1000), 0);
  assert.equal(savingPercent(1000, 1200), 0);
  assert.equal(savingPercent(0, 0), 0);
});

const P = (o) => ({ id: o.id, name_fr: o.fr || '', name_ar: o.ar || '', is_published: true, is_available: true, product_variants: [], ...o });
test('product attention: sold-out and partially unavailable are real states; hidden products are ignored', () => {
  const products = [
    P({ id: 1, fr: 'Robe', is_available: false }),                                                      // no variants, off
    P({ id: 2, fr: 'Sac', product_variants: [{ is_available: false }, { is_available: false }] }),      // all variants off
    P({ id: 3, fr: 'Veste', product_variants: [{ is_available: true }, { is_available: false }] }),     // partial
    P({ id: 4, fr: 'Jean', product_variants: [{ is_available: true }, { is_available: true }] }),       // fine
    P({ id: 5, fr: 'Cachee', is_published: false, is_available: false }),                               // hidden: not flagged
  ];
  const { soldOut, partial } = productAttention(products);
  assert.deepEqual(soldOut.map((p) => p.id), [1, 2]);
  assert.deepEqual(partial.map((p) => p.id), [3]);
});

test('product list filter: text on both names + state chips', () => {
  const products = [P({ id: 1, fr: 'Robe rouge', ar: 'فستان' }), P({ id: 2, fr: 'Sac', ar: 'حقيبة', is_published: false }), P({ id: 3, fr: 'Veste', is_available: false })];
  assert.equal(filterProducts(products, { q: 'robe' }).length, 1);
  assert.equal(filterProducts(products, { q: 'حقيبة' }).length, 1);
  assert.equal(filterProducts(products, { state: 'hidden' }).map((p) => p.id).join(), '2');
  assert.equal(filterProducts(products, { state: 'published' }).length, 2);
  assert.equal(filterProducts(products, { state: 'soldout' }).map((p) => p.id).join(), '3');
  assert.equal(filterProducts(products, { q: '  ' , state: 'all' }).length, 3);
});

test('report KPIs: no average without sales, nothing invented', () => {
  assert.equal(reportKpis(null), null);
  assert.equal(reportKpis({ orders_total: 3, sales: { count: 0, amount: 0 }, cancelled: { count: 1 } }).average, null);
  const k = reportKpis({ orders_total: 5, sales: { count: 2, amount: 300 }, cancelled: { count: 1 } });
  assert.equal(k.average, 150); assert.equal(k.salesAmount, 300); assert.equal(k.cancelled, 1);
});

test('chart: missing days are filled with real zeros and heights are relative to the tallest bar', () => {
  const rows = [{ period: '2026-12-01', orders: 2, sales: 200 }, { period: '2026-12-03', orders: 1, sales: 100 }];
  const days = fillDays(rows, '2026-12-01', '2026-12-04');
  assert.deepEqual(days.map((d) => d.period), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  assert.deepEqual(days.map((d) => d.sales), [200, 0, 100, 0]);
  assert.deepEqual(chartBars(days).map((b) => b.height), [100, 0, 50, 0]);
  assert.deepEqual(chartBars([{ period: 'x', orders: 0, sales: 0 }]).map((b) => b.height), [0]);
});

test('i18n: every key used by the new admin screens exists in both languages', () => {
  const src = ['src/admin/Pages.jsx', 'src/admin/Products.jsx', 'src/admin/ImageStats.jsx', 'src/admin/MiniBars.jsx', 'src/admin/Commerce.jsx'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const keys = new Set([...src.matchAll(/t\('((?:admin\.(?:dash|img|prod)|admin\.orders\.(?:results|noMatch))[\w.]*)'\)/g)].map((m) => m[1]));
  for (const e of ['type', 'svg', 'gif', 'tooLarge', 'unreadable', 'tooBig']) keys.add(`admin.img.err.${e}`);
  for (const k of ['all', 'published', 'hidden', 'soldout', 'partial']) keys.add(`admin.prod.f.${k}`);
  assert.ok(keys.size > 30);
  for (const lang of ['ar', 'fr']) for (const k of keys) assert.ok(dictionary[lang][k], `${lang} missing ${k}`);
});

test('product image paths: every upload goes through the compressing pipeline, no base64 in the database layer', () => {
  const svc = fs.readFileSync('src/services/admin.js', 'utf8');
  const form = fs.readFileSync('src/admin/Products.jsx', 'utf8');
  const colors = fs.readFileSync('src/admin/ColorsEditor.jsx', 'utf8');
  assert.match(form, /optimizeImage/);
  assert.match(colors, /onAddFiles/);                       // per-colour picker reuses the form's addFiles
  assert.doesNotMatch(colors, /optimizeImage|createObjectURL/);
  assert.match(svc, /product_images'\)\.insert\(\{ product_id: id, path/);
  assert.doesNotMatch(svc, /readAsDataURL|base64/i);
  // old photos are removed only after new ones are uploaded and referenced
  assert.ok(svc.indexOf("insert({ product_id: id, path") < svc.indexOf("delete().in('id', removedImages"));
});
