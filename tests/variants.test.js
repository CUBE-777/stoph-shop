import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHex, rgbToHex, hexToRgb, averageRegion, dominantColors, nearestColorName, cssColor, isLightColor,
} from '../src/lib/color.js';
import { buildOptions, initialSelection, resolveVariant, optionAvailability, selectOption, missingChoices, colorName, visibleSizes, imagesForColor } from '../src/lib/variants.js';
import { addColorGroup, addSizes, autoLabels, canGroup, groupVariants, matrixProblem, parseSizes, removeGroup, removedIds, setGroupColor, syncSizes } from '../src/lib/variantGroups.js';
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

test('selection: first colour in stock is pre-selected, sizes follow the chosen colour, size is cleared when not offered', () => {
  const vs = [V('#000000', 'M'), V('#000000', 'L', false), V('#ff0000', 'M', false), V('#ff0000', 'L')];
  const o = buildOptions(vs);
  assert.deepEqual(initialSelection(o, vs, { preselect: false }), { color: null, size: null });
  assert.deepEqual(initialSelection(o, vs), { color: '#000000', size: null });
  assert.deepEqual(initialSelection(o, vs, { color: 'ff0000', size: 'l' }), { color: '#ff0000', size: 'l' });
  assert.deepEqual(initialSelection(o, vs, { color: 'ff0000', size: 'm' }), { color: '#ff0000', size: null });   // M is sold out in red
  assert.deepEqual(initialSelection(buildOptions([V('#000', 'M'), V('#111', 'M')]), [V('#000', 'M'), V('#111', 'M')]), { color: '#000', size: 'm' });
  assert.deepEqual(missingChoices(o, { color: null, size: null }), ['color', 'size']);
  let sel = selectOption(vs, o, { color: null, size: null }, 'color', '#000000');
  assert.deepEqual(visibleSizes(vs, o, sel).map((x) => [x.key, x.available]), [['m', true], ['l', false]]);   // L is listed but sold out in black
  assert.equal(resolveVariant(vs, o, sel), null);
  sel = selectOption(vs, o, sel, 'size', 'm');
  assert.equal(resolveVariant(vs, o, sel).id, '#000000-M');
  sel = selectOption(vs, o, sel, 'color', '#ff0000');                       // red has no M in stock -> size cleared
  assert.equal(sel.size, null);
  assert.deepEqual(visibleSizes(vs, o, { color: null, size: null }), []);   // colours exist, none chosen: nothing to list yet
  assert.deepEqual(optionAvailability(vs, o, { color: null, size: null }).colors, [true, true]);
});

test('sizes shown for a colour are only the ones that colour comes in', () => {
  const vs = [V('#000000', 'S'), V('#000000', 'M'), V('#ff0000', 'M'), V('#ff0000', 'L'), V('#ff0000', 'XL')];
  const o = buildOptions(vs);
  assert.deepEqual(visibleSizes(vs, o, { color: '#000000', size: null }).map((x) => x.value), ['S', 'M']);
  assert.deepEqual(visibleSizes(vs, o, { color: '#ff0000', size: null }).map((x) => x.value), ['M', 'L', 'XL']);
  const sizeOnly = [V('', 'S'), V('', 'M')];
  assert.deepEqual(visibleSizes(sizeOnly, buildOptions(sizeOnly), { color: null, size: null }).map((x) => x.value), ['S', 'M']);
});

test('photos: a colour shows its own photos first, then general ones; unknown colour falls back', () => {
  const im = [{ path: 'a', color: null }, { path: 'b', color: '#000000' }, { path: 'c', color: '#ff0000' }, { path: 'd', color: '#000000' }];
  assert.deepEqual(imagesForColor(im, '#000000').map((i) => i.path), ['b', 'd', 'a']);
  assert.deepEqual(imagesForColor(im, '#ff0000').map((i) => i.path), ['c', 'a']);
  assert.deepEqual(imagesForColor(im, '#00ff00').map((i) => i.path), ['a']);
  assert.deepEqual(imagesForColor(im, null).map((i) => i.path), ['a', 'b', 'c', 'd']);
  assert.deepEqual(imagesForColor([{ path: 'x', color: '#111111' }], '#222222').map((i) => i.path), ['x']);
});

test('admin groups: add colour copies sizes, add sizes per colour, sync, labels, validation', () => {
  let vs = addColorGroup([], '#000000');
  assert.equal(vs.length, 1); assert.equal(vs[0].size, '');
  vs = addSizes(vs, '#000000', parseSizes('S, M  L،M'));
  assert.deepEqual(vs.map((v) => v.size), ['S', 'M', 'L']);              // the size-less row was reused, duplicates ignored
  vs = addColorGroup(vs, '#FF0000');
  assert.deepEqual(groupVariants(vs).map((g) => g.rows.length), [3, 3]);   // red starts with black's sizes
  assert.equal(addColorGroup(vs, '#ff0000'), vs);                           // same colour twice: unchanged
  vs = removeGroup(vs, '#ff0000'); vs = addColorGroup(vs, '#00ff00'); vs = addSizes(vs, '#00ff00', ['XL']);
  assert.deepEqual(groupVariants(vs)[1].rows.map((r) => r.v.size), ['S', 'M', 'L', 'XL']);
  assert.equal(matrixProblem(vs), null);
  assert.equal(matrixProblem(addSizes(vs, '#000000', ['S'])), null);        // existing size is skipped, not duplicated
  const broken = [...vs, { ...vs[0] }];
  assert.equal(matrixProblem(broken), 'admin.cv.invalid');
  const synced = syncSizes(vs, '#00ff00');
  assert.deepEqual(groupVariants(synced)[0].rows.map((r) => r.v.size), ['S', 'M', 'L', 'XL']);
  const labelled = autoLabels([{ color: '#0d0d0d', size: 'L' }, { color: '#0d0d0d', size: '' }]);
  assert.deepEqual([labelled[0].label_fr, labelled[0].label_ar, labelled[1].label_fr], ['Noir / L', 'أسود / L', 'Noir']);
  assert.deepEqual(removedIds([{ id: 1 }, { id: 2 }, {}], [{ id: 2 }]), [1]);
  assert.equal(canGroup([{ color: '#000', size: 'M' }]), true);
  assert.equal(canGroup([{ color: '', size: '', capacity: '64GB' }]), false);
  assert.deepEqual(setGroupColor([{ color: '#000' }, { color: '#111' }], '#000', '#222').map((v) => v.color), ['#222', '#111']);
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
