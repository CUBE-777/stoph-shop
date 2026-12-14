// Pure colour helpers (no React, no DOM) — unit-tested in tests/color.test.js.
// Used by the admin eyedropper (pick a product colour from its photo) and by the storefront swatches.

const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));

// '#abc' | 'ABC' | '#AABBCC'  ->  '#aabbcc'   (anything else -> null)
export function normalizeHex(v) {
  let s = String(v ?? '').trim().toLowerCase();
  if (s.startsWith('#')) s = s.slice(1);
  if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('');
  return /^[0-9a-f]{6}$/.test(s) ? `#${s}` : null;
}
export const rgbToHex = ({ r, g, b }) => `#${[r, g, b].map((x) => clamp(x).toString(16).padStart(2, '0')).join('')}`;
export function hexToRgb(hex) {
  const h = normalizeHex(hex);
  return h ? { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) } : null;
}

// Average colour of a (2*radius+1)² square around (cx, cy). `data` is ImageData.data (RGBA).
// Averaging is what makes the eyedropper "professional": one pixel is often sensor noise or a highlight.
// Mostly-transparent pixels are ignored; returns null when nothing opaque was found.
export function averageRegion(data, width, height, cx, cy, radius = 2) {
  let r = 0, g = 0, b = 0, n = 0;
  const x0 = Math.max(0, Math.floor(cx) - radius), x1 = Math.min(width - 1, Math.floor(cx) + radius);
  const y0 = Math.max(0, Math.floor(cy) - radius), y1 = Math.min(height - 1, Math.floor(cy) + radius);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 128) continue;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1;
    }
  }
  return n ? { r: r / n, g: g / n, b: b / n } : null;
}

// Perceptual-ish distance ("redmean"), good enough for naming and de-duplicating colours.
export function colorDistance(a, b) {
  const rm = (a.r + b.r) / 2;
  const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

export function relativeLuminance(hex) {
  const c = hexToRgb(hex);
  if (!c) return 0;
  const [r, g, b] = [c.r, c.g, c.b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const isLightColor = (hex) => relativeLuminance(hex) > 0.6;

// Background of a studio shot: the border of the picture, when it is (almost) one flat colour. Otherwise null.
function flatBackground(data, width, height) {
  const pts = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 12));
  for (let x = 0; x < width; x += step) { pts.push([x, 0], [x, height - 1]); }
  for (let y = 0; y < height; y += step) { pts.push([0, y], [width - 1, y]); }
  const cols = pts.map(([x, y]) => averageRegion(data, width, height, x, y, 1)).filter(Boolean);
  if (cols.length < 8) return null;
  const mean = { r: 0, g: 0, b: 0 };
  cols.forEach((c) => { mean.r += c.r / cols.length; mean.g += c.g / cols.length; mean.b += c.b / cols.length; });
  const flat = cols.filter((c) => colorDistance(c, mean) < 40).length / cols.length;
  return flat > 0.85 ? mean : null;
}

// Dominant colours of an image (median-cut quantisation). Returns [{ hex, share }] sorted by share, highest first.
// A flat studio background (white sweep, grey wall…) and transparent pixels are left out so the palette shows the PRODUCT.
export function dominantColors(data, width, height, count = 6) {
  const bg = flatBackground(data, width, height);
  const total = width * height;
  const stride = Math.max(1, Math.floor(total / 24000));
  let px = [];
  for (let p = 0; p < total; p += stride) {
    const i = p * 4;
    if (data[i + 3] < 128) continue;
    const c = { r: data[i], g: data[i + 1], b: data[i + 2] };
    if (bg && colorDistance(c, bg) < 34) continue;
    px.push(c);
  }
  if (!px.length) return [];
  const all = px.length;
  let boxes = [px];
  while (boxes.length < count * 2) {
    // split the box with the widest colour range at its median
    let best = -1, bestRange = 0, bestCh = 'r';
    boxes.forEach((bx, k) => {
      if (bx.length < 2) return;
      for (const ch of ['r', 'g', 'b']) {
        let lo = 255, hi = 0;
        for (const c of bx) { if (c[ch] < lo) lo = c[ch]; if (c[ch] > hi) hi = c[ch]; }
        if (hi - lo > bestRange) { bestRange = hi - lo; best = k; bestCh = ch; }
      }
    });
    if (best === -1 || bestRange < 8) break;
    const bx = boxes[best].slice().sort((a, b) => a[bestCh] - b[bestCh]);
    const mid = bx.length >> 1;
    boxes.splice(best, 1, bx.slice(0, mid), bx.slice(mid));
  }
  const out = boxes.map((bx) => {
    const m = { r: 0, g: 0, b: 0 };
    bx.forEach((c) => { m.r += c.r; m.g += c.g; m.b += c.b; });
    const rgb = { r: m.r / bx.length, g: m.g / bx.length, b: m.b / bx.length };
    return { rgb, share: bx.length / all };
  }).sort((a, b) => b.share - a.share);
  // merge look-alikes into the bigger one, keep the top `count`
  const kept = [];
  for (const o of out) {
    const twin = kept.find((k) => colorDistance(k.rgb, o.rgb) < 38);
    if (twin) twin.share += o.share; else kept.push({ ...o });
  }
  return kept.sort((a, b) => b.share - a.share).slice(0, count).map((k) => ({ hex: rgbToHex(k.rgb), share: k.share }));
}

// Names shown to the merchant (and to shoppers when a variant only stores a hex code).
export const NAMED_COLORS = [
  { hex: '#111111', ar: 'أسود', fr: 'Noir' },
  { hex: '#3b3b3b', ar: 'رمادي غامق', fr: 'Gris foncé' },
  { hex: '#8a8a8a', ar: 'رمادي', fr: 'Gris' },
  { hex: '#c9c9c9', ar: 'رمادي فاتح', fr: 'Gris clair' },
  { hex: '#fafafa', ar: 'أبيض', fr: 'Blanc' },
  { hex: '#f3ead3', ar: 'كريمي', fr: 'Crème' },
  { hex: '#d9c3a0', ar: 'بيج', fr: 'Beige' },
  { hex: '#6d4c41', ar: 'بني', fr: 'Marron' },
  { hex: '#d32f2f', ar: 'أحمر', fr: 'Rouge' },
  { hex: '#7b1e2b', ar: 'عنابي', fr: 'Bordeaux' },
  { hex: '#f57c00', ar: 'برتقالي', fr: 'Orange' },
  { hex: '#fbc02d', ar: 'أصفر', fr: 'Jaune' },
  { hex: '#c9a227', ar: 'ذهبي', fr: 'Doré' },
  { hex: '#2e9e4f', ar: 'أخضر', fr: 'Vert' },
  { hex: '#1b5e20', ar: 'أخضر غامق', fr: 'Vert foncé' },
  { hex: '#6b6b2f', ar: 'زيتي', fr: 'Kaki' },
  { hex: '#1abc9c', ar: 'تركوازي', fr: 'Turquoise' },
  { hex: '#7ec8f0', ar: 'أزرق سماوي', fr: 'Bleu ciel' },
  { hex: '#1e66d0', ar: 'أزرق', fr: 'Bleu' },
  { hex: '#14213d', ar: 'كحلي', fr: 'Bleu marine' },
  { hex: '#7b3fb0', ar: 'بنفسجي', fr: 'Violet' },
  { hex: '#f48fb1', ar: 'وردي', fr: 'Rose' },
  { hex: '#d81b8a', ar: 'فوشيا', fr: 'Fuchsia' },
];
export function nearestColorName(hex) {
  const c = hexToRgb(hex);
  if (!c) return null;
  let best = NAMED_COLORS[0], bd = Infinity;
  for (const n of NAMED_COLORS) { const d = colorDistance(c, hexToRgb(n.hex)); if (d < bd) { bd = d; best = n; } }
  return { ar: best.ar, fr: best.fr };
}

// Only hex codes and a few plain CSS names are ever painted; anything else (free text like "أحمر") is shown as text.
const CSS_NAMES = new Set(['black', 'white', 'silver', 'gray', 'grey', 'red', 'orange', 'yellow', 'green', 'blue', 'navy', 'purple', 'pink', 'brown', 'beige', 'gold', 'teal']);
export function cssColor(v) {
  const hex = normalizeHex(v);
  if (hex) return hex;
  const s = String(v ?? '').trim().toLowerCase();
  return CSS_NAMES.has(s) ? s : null;
}
