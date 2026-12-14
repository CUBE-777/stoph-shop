// Admin side of the colour × size model (pure, no React) — unit-tested in tests/variants.test.js.
// The merchant edits COLOURS, each with its list of SIZES; the database still stores one flat product_variants row per
// (colour, size) pair. These helpers convert between the two views and always return NEW arrays.
import { buildOptions, optKey } from './variants.js';
import { nearestColorName } from './color.js';

const norm = (s) => String(s ?? '').trim();
const BLANK = { label_ar: '', label_fr: '', color: '', size: '', capacity: '', is_available: true };

// Can the grouped editor represent every row? (capacity-only or label-only rows keep the classic row editor.)
export const canGroup = (variants) => (variants || []).every((v) => !norm(v.capacity) && (norm(v.color) || norm(v.size)));

// -> [{ key, color, rows: [{ v, index }] }] in order of first appearance. Rows without a colour form the group with key ''.
export function groupVariants(variants) {
  const out = [];
  (variants || []).forEach((v, index) => {
    const key = optKey(v.color);
    let g = out.find((x) => x.key === key);
    if (!g) { g = { key, color: norm(v.color), rows: [] }; out.push(g); }
    g.rows.push({ v, index });
  });
  return out;
}

// Splits "S, M  L،XL" into unique, trimmed size names.
export function parseSizes(text) {
  const seen = new Set(), out = [];
  for (const raw of String(text ?? '').split(/[,،;\n\t ]+/)) {
    const s = raw.trim().slice(0, 20);
    if (s && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push(s); }
  }
  return out;
}

// New colour. It starts with the same sizes as the previous colour (the usual case), all in stock.
export function addColorGroup(variants, color) {
  const key = optKey(color);
  const groups = groupVariants(variants);
  if (groups.some((g) => g.key === key)) return variants;
  const prev = groups[groups.length - 1];
  const sizes = prev ? prev.rows.map((r) => norm(r.v.size)).filter(Boolean) : [];
  const rows = (sizes.length ? sizes : ['']).map((size) => ({ ...BLANK, color: norm(color), size }));
  return [...variants, ...rows];
}

// Adds sizes to one colour (skipping ones it already has). A colour that only had a size-less row reuses that row.
export function addSizes(variants, colorKey, sizes) {
  let out = [...variants];
  for (const size of sizes.map(norm).filter(Boolean)) {
    const g = groupVariants(out).find((x) => x.key === colorKey);
    if (!g) { if (colorKey === '') out.push({ ...BLANK, size }); continue; }   // first size of a product without colours
    if (g.rows.some((r) => optKey(r.v.size) === optKey(size))) continue;
    if (g.rows.length === 1 && !norm(g.rows[0].v.size)) { out[g.rows[0].index] = { ...g.rows[0].v, size }; continue; }
    const last = g.rows[g.rows.length - 1];
    out.splice(last.index + 1, 0, { ...BLANK, color: g.color, size });
  }
  return out;
}

// Copies the sizes of one colour to every other colour (adds the missing ones, removes nothing).
export function syncSizes(variants, fromKey) {
  const from = groupVariants(variants).find((g) => g.key === fromKey);
  if (!from) return variants;
  const sizes = from.rows.map((r) => norm(r.v.size)).filter(Boolean);
  return groupVariants(variants).reduce((acc, g) => (g.key === fromKey ? acc : addSizes(acc, g.key, sizes)), variants);
}

export const removeRow = (variants, index) => variants.filter((_, i) => i !== index);
export const removeGroup = (variants, colorKey) => variants.filter((v) => optKey(v.color) !== colorKey);
export const setGroupColor = (variants, colorKey, color) => variants.map((v) => (optKey(v.color) === colorKey ? { ...v, color: norm(color) } : v));
export const setRow = (variants, index, patch) => variants.map((v, i) => (i === index ? { ...v, ...patch } : v));

// ids that existed before and are gone now (the save routine deletes them in the database)
export const removedIds = (before, after) => (before || []).filter((v) => v.id && !(after || []).some((x) => x.id === v.id)).map((v) => v.id);

// Labels are generated, not typed: "كحلي / L" · "Bleu marine / L" (they appear in the cart and in orders).
export function autoLabels(variants) {
  return variants.map((v) => {
    const size = norm(v.size), color = norm(v.color);
    const nm = color.startsWith('#') ? nearestColorName(color) : null;
    const join = (c, s) => [c, s].filter(Boolean).join(' / ');
    return { ...v, label_ar: join(nm ? nm.ar : color, size), label_fr: join(nm ? nm.fr : color, size) };
  });
}

// null when the rows form a valid matrix (what the storefront needs), else a translation key for the problem.
export function matrixProblem(variants) {
  if (!variants.length) return null;
  return buildOptions(variants) ? null : 'admin.cv.invalid';
}
