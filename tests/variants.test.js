import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHex, rgbToHex, hexToRgb, averageRegion, dominantColors, nearestColorName, cssColor, isLightColor,
} from '../src/lib/color.js';
import { buildOptions, initialSelection, resolveVariant, optionAvailability, selectOption, missingChoices, colorName } from '../src/lib/variants.js';
import { dictionary } from '../src/i18n/dictionary.js';

const V = (color, size, is_available = true, id = `${color}-${size}`) => ({ id, color, size, is_available });

test('hex helpers normalise and reject junk', () => {
  assert.equal(normalizeHex('#ABC'), '#aabbcc');
  assert.equal(normalizeHex('112233'), '#112233');
  assert.equal(normalizeHex('red'), null);
  assert.equal(normalizeHex('#12345'), null);
  assert.equal(rgbToHex({ r: 255, g: 0, b: 128.4 }), '#ff0080');
  assert.deepEqual(hexToRgb('#0a0b0c'), { r: 10, g: 11, b: 12 });
  assert.equal(cssColor('Black'), 'black');
  assert.equal(cssColor('أحمر'), null);
  assert.equal(cssColor('url(javascript:x)'), null);
  assert.equal(isLightColor('#ffffff'), true);
  assert.equal(isLightColor('#101010'), false);
});

function image(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const [r, g, b, a = 255] = fn(x, y); data.set([r, g, b, a], (y * w + x) * 4); }
  return data;
}

test('eyedropper averages a region (noise-proof) and ignores transparent pixels', () => {
  const d = image(10, 10, (x, y) => ((x + y) % 2 ? [200, 0, 0] : [100, 0, 0]));
  const avg = averageRegion(d, 10, 10, 5, 5, 2);
  assert.ok(Math.abs(avg.r - 150) < 10 && avg.g === 0);
  const half = image(4, 4, (x) => (x < 2 ? [0, 0, 255, 0] : [0, 255, 0, 255]));
  assert.deepEqual(averageRegion(half, 4, 4, 1, 1, 3), { r: 0, g: 255, b: 0 });
  assert.equal(averageRegion(image(2, 2, () => [1, 2, 3, 0]), 2, 2, 0, 0, 1), null);
});

test('palette finds the product colour and skips a flat studio background', () => {
  const d = image(60, 60, (x, y) => (x > 15 && x < 45 && y > 15 && y < 45 ? [20, 60, 200] : [255, 255, 255]));
  const pal = dominantColors(d, 60, 60, 4);
  assert.ok(pal.length >= 1);
  assert.equal(nearestColorName(pal[0].hex).fr, 'Bleu');
  assert.ok(!pal.some((c) => c.hex === '#ffffff'));
});

test('colour names: nearest named colour in both languages', () => {
  assert.deepEqual(nearestColorName('#0d0d0d'), { ar: 'أسود', fr: 'Noir' });
  assert.equal(nearestColorName('#d02020').fr, 'Rouge');
  assert.equal(nearestColorName('nope'), null);
});

test('option matrix: built only for uniform, non-duplicated colour/size rows', () => {
  assert.equal(buildOptions([]), null);
  assert.equal(buildOptions([{ color: '', size: '', capacity: '64GB' }]), null);
  assert.equal(buildOptions([V('#000', 'M'), V('', 'L')]), null);              // mixed
  assert.equal(buildOptions([V('#000', 'M'), V('#000', 'M', true, 'dup')]), null);
  const o = buildOptions([V('#000000', 'M'), V('#000000', 'L'), V('#ff0000', 'M')]);
  assert.deepEqual(o.colors.map((c) => c.key), ['#000000', '#ff0000']);
  assert.deepEqual(o.sizes.map((s) => s.key), ['m', 'l']);
});

test('selection: single choices auto-select, availability follows the chosen colour, size is cleared when not offered', () => {
  const vs = [V('#000000', 'M'), V('#000000', 'L', false), V('#ff0000', 'M', false), V('#ff0000', 'L')];
  const o = buildOptions(vs);
  assert.deepEqual(initialSelection(o), { color: null, size: null });
  assert.deepEqual(initialSelection(buildOptions([V('#000', 'M'), V('#111', 'M')])), { color: null, size: 'm' });
  assert.deepEqual(missingChoices(o, { color: null, size: null }), ['color', 'size']);
  let sel = selectOption(vs, o, { color: null, size: null }, 'color', '#000000');
  assert.deepEqual(optionAvailability(vs, o, sel).sizes, [true, false]);       // L sold out in black
  assert.equal(resolveVariant(vs, o, sel), null);                              // size still missing
  sel = selectOption(vs, o, sel, 'size', 'm');
  assert.equal(resolveVariant(vs, o, sel).id, '#000000-M');
  sel = selectOption(vs, o, sel, 'color', '#ff0000');                          // red has no M in stock -> size cleared
  assert.equal(sel.size, null);
  assert.deepEqual(optionAvailability(vs, o, { color: null, size: null }).colors, [true, true]);
});

test('colour name shown to shoppers: hex -> nearest name, free text kept', () => {
  const o = buildOptions([V('#0d0d0d', 'M'), V('أحمر', 'M', true, 'x')].slice(0, 1));
  assert.equal(colorName(o.colors[0], 'fr'), 'Noir');
  assert.equal(colorName({ value: 'أحمر', css: null }, 'ar'), 'أحمر');
});

test('translations: eyedropper and option keys exist in both languages', () => {
  for (const k of ['product.color', 'product.size', 'product.pickBoth', 'admin.cp.title', 'admin.cp.apply', 'admin.cp.area.m']) {
    assert.ok(dictionary.ar[k] && dictionary.fr[k], k);
  }
});
