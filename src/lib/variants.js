// Colour × size option matrix for the product page (no React, no network) — unit-tested in tests/variants.test.js.
// The database keeps ONE flat row per purchasable combination (product_variants). This file turns those rows into
// two independent choices (colour, size) and answers "what is still available if the shopper picks X?".
// Products that do not fit the model (capacity-only, mixed rows, duplicate pairs) return null and keep the classic button list.
import { cssColor, nearestColorName } from './color.js';

const norm = (s) => String(s ?? '').trim();
export const optKey = (s) => norm(s).toLowerCase();

// -> { colors: [{ key, value, css }], sizes: [{ key, value }] } | null
export function buildOptions(variants) {
  const vs = variants || [];
  if (!vs.length) return null;
  const withColor = vs.filter((v) => norm(v.color)).length;
  const withSize = vs.filter((v) => norm(v.size)).length;
  if (withColor !== 0 && withColor !== vs.length) return null;     // mixed rows: keep the classic list
  if (withSize !== 0 && withSize !== vs.length) return null;
  if (withColor === 0 && withSize === 0) return null;
  const seen = new Set();
  for (const v of vs) { const k = `${optKey(v.color)}|${optKey(v.size)}`; if (seen.has(k)) return null; seen.add(k); }
  const colors = [], sizes = [];
  for (const v of vs) {
    if (norm(v.color) && !colors.some((c) => c.key === optKey(v.color))) colors.push({ key: optKey(v.color), value: norm(v.color), css: cssColor(v.color) });
    if (norm(v.size) && !sizes.some((s) => s.key === optKey(v.size))) sizes.push({ key: optKey(v.size), value: norm(v.size) });
  }
  return { colors, sizes };
}

export const emptySelection = () => ({ color: null, size: null });

// URL form of a colour key: '#14213d' -> '14213d' (no '#', which would start a URL fragment).
export const colorParam = (key) => String(key ?? '').replace(/^#/, '');

// Sizes that exist in one colour, in the order the merchant entered them: [{ key, value, available }].
// With colours but none chosen yet there is nothing to list (the shopper picks the colour first).
export function visibleSizes(variants, opts, sel) {
  if (!opts || !opts.sizes.length) return [];
  if (opts.colors.length && sel.color == null) return [];
  const out = [];
  for (const v of variants || []) {
    if (sel.color != null && optKey(v.color) !== sel.color) continue;
    const k = optKey(v.size);
    if (!k) continue;
    const found = out.find((x) => x.key === k);
    if (found) found.available = found.available || !!v.is_available;
    else out.push({ key: k, value: norm(v.size), available: !!v.is_available });
  }
  return out;
}

// What is selected when the page opens. `want` carries values from the URL (?color=14213d&size=m).
// The first colour that still has stock is pre-selected (like the big stores) so the photos and sizes are visible at once;
// a colour with a single size selects that size too.
export function initialSelection(opts, variants = [], want = {}) {
  if (!opts) return emptySelection();
  const sel = emptySelection();
  const wanted = want.color ? opts.colors.find((c) => colorParam(c.key) === String(want.color).toLowerCase().replace(/^#/, '')) : null;
  if (wanted) sel.color = wanted.key;
  else if (opts.colors.length === 1) sel.color = opts.colors[0].key;
  else if (opts.colors.length > 1 && want.preselect !== false) {
    const first = opts.colors.find((c) => variants.some((v) => v.is_available && optKey(v.color) === c.key));
    sel.color = first ? first.key : null;
  }
  const vis = visibleSizes(variants, opts, sel);
  const ws = want.size ? vis.find((x) => x.key === String(want.size).toLowerCase() && x.available) : null;
  if (ws) sel.size = ws.key;
  else if (vis.length === 1 && vis[0].available) sel.size = vis[0].key;
  return sel;
}

const matches = (v, sel) => (sel.color == null || optKey(v.color) === sel.color) && (sel.size == null || optKey(v.size) === sel.size);

// The variant row for a complete selection (every dimension that exists must be chosen).
export function resolveVariant(variants, opts, sel) {
  if (!opts) return null;
  if (opts.colors.length && sel.color == null) return null;
  if (opts.sizes.length && sel.size == null) return null;
  return (variants || []).find((v) => matches(v, sel)) || null;
}

// Availability of every option given the current selection:
//  - a colour is available when at least one of its sizes is in stock (it stays selectable even if the chosen size is not available in it);
//  - a size is available when it is in stock in the chosen colour (or in any colour while none is chosen).
export function optionAvailability(variants, opts, sel) {
  const vs = variants || [];
  return {
    colors: opts.colors.map((c) => vs.some((v) => v.is_available && optKey(v.color) === c.key)),
    sizes: opts.sizes.map((s) => vs.some((v) => v.is_available && optKey(v.size) === s.key && (sel.color == null || optKey(v.color) === sel.color))),
  };
}

// Choosing a colour may invalidate the chosen size (not made in that colour / sold out): then the size is cleared, never silently swapped.
// A colour that comes in exactly one size selects it.
export function selectOption(variants, opts, sel, dim, key) {
  const next = { ...sel, [dim]: key };
  if (dim === 'color') {
    const vis = visibleSizes(variants, opts, next);
    const keep = next.size != null && vis.some((x) => x.key === next.size && x.available);
    if (!keep) next.size = vis.length === 1 && vis[0].available ? vis[0].key : null;
  }
  return next;
}

// Photos shown for a colour: its own first, then the general ones (no colour set). A colour without photos shows the general ones,
// or every photo when there are none. No colour chosen -> every photo.
export function imagesForColor(images, colorKey) {
  const all = images || [];
  if (colorKey == null) return all;
  const own = all.filter((i) => optKey(i.color) === colorKey);
  const general = all.filter((i) => !optKey(i.color));
  if (own.length) return [...own, ...general];
  return general.length ? general : all;
}

// What is still missing before "add to cart" can work: [] | ['color'] | ['size'] | ['color', 'size']
export function missingChoices(opts, sel) {
  if (!opts) return [];
  const out = [];
  if (opts.colors.length && sel.color == null) out.push('color');
  if (opts.sizes.length && sel.size == null) out.push('size');
  return out;
}

// Shopper-facing colour name: the nearest named colour for a hex code, the typed text for free-text colours.
export function colorName(opt, lang) {
  if (!opt) return '';
  if (opt.css && opt.value.startsWith('#')) return nearestColorName(opt.css)?.[lang === 'fr' ? 'fr' : 'ar'] || opt.value;
  return opt.value;
}
