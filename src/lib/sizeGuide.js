// Size guide: data shape, admin validation and the size suggestion (no React, no network) — unit-tested.
import { optKey } from './variants.js';

export const GIRTHS = ['chest', 'waist', 'hips'];
export const DIMS = ['height', 'weight', ...GIRTHS];
export const LIMITS = { height: [50, 250], weight: [10, 300], chest: [30, 220], waist: [30, 220], hips: [30, 220] };
export const MAX_SIZES = 30;
const SCALE = { height: 5, weight: 5, chest: 4, waist: 4, hips: 4 };      // one "step" outside a range
const WEIGHT = { height: 1, weight: 1.2, chest: 1.5, waist: 1.5, hips: 1.5 };   // body measurements say more than height
const MAX_STEPS = 2;                                                      // further than this from a range = no honest suggestion

const norm = (s) => String(s ?? '').trim();

// "١٧٥" / "62,5" -> number; anything else -> null
export function toNumber(text) {
  const s = norm(text).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,،٫]/g, '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
export const inLimits = (dim, n) => n != null && n >= LIMITS[dim][0] && n <= LIMITS[dim][1];
const okRange = (dim, r) => Array.isArray(r) && r.length === 2 && inLimits(dim, r[0]) && inLimits(dim, r[1]) && r[0] <= r[1];

// Anything from the database -> a safe guide object, or null.
export function normalizeGuide(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const seen = new Set();
  const sizes = [];
  for (const s of Array.isArray(raw.sizes) ? raw.sizes.slice(0, MAX_SIZES) : []) {
    const name = norm(s?.name).slice(0, 20);
    if (!name || seen.has(optKey(name))) continue;
    seen.add(optKey(name));
    const row = { name };
    for (const d of DIMS) if (okRange(d, s[d])) row[d] = [s[d][0], s[d][1]];
    sizes.push(row);
  }
  const image = typeof raw.image === 'string' && /^[\w-]+\/[\w-]+\.(webp|jpg|png)$/.test(raw.image) ? raw.image : null;
  return { enabled: raw.enabled === true, image, sizes };
}

export const visibleGuide = (raw) => { const g = normalizeGuide(raw); return g?.enabled && (g.sizes.length || g.image) ? g : null; };   // an image on its own is a valid guide

// ---- admin form rows (strings) <-> stored rows ----
export const emptyRow = (name = '') => ({ name, ...Object.fromEntries(DIMS.flatMap((d) => [[`${d}Min`, ''], [`${d}Max`, '']])) });
export const toRows = (sizes) => (sizes || []).map((s) => ({ ...emptyRow(s.name), ...Object.fromEntries(DIMS.flatMap((d) => (s[d] ? [[`${d}Min`, String(s[d][0])], [`${d}Max`, String(s[d][1])]] : []))) }));

// -> { sizes } | { error, size, dim }. Height and weight are required when the guide is enabled; girths are optional (both ends or neither).
export function fromRows(rows, enabled, hasImage = false) {
  const sizes = [];
  const seen = new Set();
  if (enabled && !rows.length && !hasImage) return { error: 'noSizes' };
  for (const r of rows) {
    const name = norm(r.name);
    if (!name) return { error: 'name' };
    if (seen.has(optKey(name))) return { error: 'dup', size: name };
    seen.add(optKey(name));
    const row = { name };
    for (const d of DIMS) {
      const a = norm(r[`${d}Min`]), b = norm(r[`${d}Max`]);
      if (!a && !b) { if (enabled && !GIRTHS.includes(d)) return { error: 'required', size: name, dim: d }; continue; }
      const range = [toNumber(a), toNumber(b)];
      if (!okRange(d, range)) return { error: 'range', size: name, dim: d };
      row[d] = range;
    }
    sizes.push(row);
  }
  return { sizes };
}

// Stock of a size in the chosen colour (any colour while none is chosen). null = the product does not track sizes.
export function sizeStock(variants, colorKey = null) {
  const vs = variants || [];
  if (!vs.some((v) => norm(v.size))) return null;
  return (name) => vs.some((v) => v.is_available && optKey(v.size) === optKey(name) && (colorKey == null || optKey(v.color) === colorKey));
}

function score(size, m) {
  let penalty = 0, centre = 0, worst = 0, used = 0;
  for (const d of DIMS) {
    const r = size[d];
    if (!r || m[d] == null) continue;
    used += 1;
    const steps = Math.max(r[0] - m[d], 0, m[d] - r[1]) / SCALE[d];
    penalty += steps * WEIGHT[d];
    worst = Math.max(worst, steps);
    centre += (Math.abs(m[d] - (r[0] + r[1]) / 2) / ((r[1] - r[0]) / 2 || 1)) * WEIGHT[d];
  }
  return { total: penalty + centre * 0.05, worst, used };
}

// sizes in guide order (small -> large); m = { height, weight, chest?, waist?, hips? } numbers; stock from sizeStock().
// The best size is chosen from the chart alone, THEN checked against stock: a sold-out size is reported, never hidden.
// -> { status: 'none' } | { status: 'exact' | 'close', size, available, alternative: { size, fit: 'looser' | 'tighter' } | null }
export function suggestSize(sizes, m, stock = null) {
  const ranked = (sizes || []).map((s, index) => ({ name: s.name, index, ...score(s, m) }))
    .filter((s) => s.used > 0 && s.worst <= MAX_STEPS)
    .sort((a, b) => a.total - b.total || a.index - b.index);
  const best = ranked[0];
  if (!best) return { status: 'none' };
  const available = !stock || stock(best.name);
  const alt = available ? null : ranked.slice(1).find((s) => stock(s.name));
  return {
    status: best.worst === 0 ? 'exact' : 'close', size: best.name, available,
    alternative: alt ? { size: alt.name, fit: alt.index > best.index ? 'looser' : 'tighter' } : null,
  };
}
