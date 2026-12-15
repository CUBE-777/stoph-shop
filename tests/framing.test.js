import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_DEFAULT, dragFrame, frameStyle, frameToRow, isDefaultFrame, normFrame } from '../src/lib/framing.js';
import { dictionary } from '../src/i18n/dictionary.js';

test('normFrame: defaults, clamping, DB rows and garbage', () => {
  assert.deepEqual(normFrame(), FRAME_DEFAULT);
  assert.deepEqual(normFrame({ focus_x: '30', focus_y: 120, zoom: 9 }), { x: 30, y: 100, zoom: 4 });
  assert.deepEqual(normFrame({ x: -5, y: 'abc', zoom: 0.2 }), { x: 0, y: 50, zoom: 1 });
  assert.equal(isDefaultFrame({ path: 'a.webp' }), true);
  assert.equal(isDefaultFrame({ focus_y: 0 }), false);
  assert.deepEqual(frameToRow({ x: 10, y: 20, zoom: 2 }), { focus_x: 10, focus_y: 20, zoom: 2 });
});

test('frameStyle: object-position always, scale only when zoomed', () => {
  assert.deepEqual(frameStyle(), { objectPosition: '50% 50%' });
  assert.deepEqual(frameStyle({ focus_x: 20, focus_y: 0, zoom: 2 }), { objectPosition: '20% 0%', transformOrigin: '20% 0%', transform: 'scale(2)' });
});

test('dragFrame: moves the photo with the pointer, only along the axis that overflows', () => {
  const box = { w: 100, h: 100 };
  // tall photo 100x300 in a square frame: 200px of vertical overflow, none horizontal
  const a = dragFrame({ x: 50, y: 50, zoom: 1 }, 40, -20, box, { w: 100, h: 300 });
  assert.equal(a.x, 50);
  assert.equal(a.y, 60);                       // dragged up 20px = 10 % further down the photo
  assert.equal(dragFrame({ y: 5 }, 0, 500, box, { w: 100, h: 300 }).y, 0);   // clamped
  // zoom 2 on a square photo: 100px of overflow on both axes
  assert.deepEqual(dragFrame({ x: 50, y: 50, zoom: 2 }, 10, 10, box, { w: 400, h: 400 }), { x: 40, y: 40, zoom: 2 });
  assert.deepEqual(dragFrame({ zoom: 1 }, 10, 10, box, null), FRAME_DEFAULT);
});

test('framing strings exist in both languages', () => {
  const keys = Object.keys(dictionary.ar).filter((k) => k.startsWith('admin.fr.'));
  assert.ok(keys.length >= 14);
  for (const k of keys) assert.ok(dictionary.fr[k], k);
});

test('migration 15 adds the three columns with safe defaults', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../supabase/15_image_framing.sql', import.meta.url), 'utf8');
  for (const c of ['focus_x', 'focus_y', 'zoom']) assert.match(sql, new RegExp(`add column if not exists ${c}\\b.*default`));
});
