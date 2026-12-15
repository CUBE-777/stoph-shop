// Pure helpers for the admin dashboard / product list (no DOM, unit-tested). Only real data goes in: nothing is estimated or invented.
import { productAvailability } from './shop.js';

// Stock is tracked as availability (product / variant on-off), not as quantities: there is no stock column in the schema.
// soldOut = published but nothing can be ordered; partial = some variants are off while others are on.
export function productAttention(products = []) {
  const soldOut = []; const partial = [];
  for (const p of products) {
    const vs = p.product_variants || [];
    const { available } = productAvailability(p);
    if (p.is_published && !available) soldOut.push(p);
    else if (p.is_published && vs.length > 1 && vs.some((v) => !v.is_available) && vs.some((v) => v.is_available)) partial.push(p);
  }
  return { soldOut, partial };
}

// Filter for the admin product list: free text on both names + a state chip.
export function filterProducts(products = [], { q = '', state = 'all' } = {}) {
  const needle = String(q).trim().toLowerCase();
  const { soldOut, partial } = productAttention(products);
  const out = new Set(soldOut); const part = new Set(partial);
  return products.filter((p) => {
    if (needle && !`${p.name_fr || ''} ${p.name_ar || ''}`.toLowerCase().includes(needle)) return false;
    if (state === 'published') return !!p.is_published;
    if (state === 'hidden') return !p.is_published;
    if (state === 'soldout') return out.has(p);
    if (state === 'partial') return part.has(p);
    return true;
  });
}

// KPIs from admin_report(): average order value is computed only when there are sales.
export function reportKpis(r) {
  if (!r) return null;
  const count = r.sales?.count || 0;
  const amount = Number(r.sales?.amount) || 0;
  return { orders: r.orders_total || 0, salesAmount: amount, salesCount: count, average: count > 0 ? amount / count : null, cancelled: r.cancelled?.count || 0 };
}

// admin_report() only returns days that have orders: fill the missing days of [from, to] (YYYY-MM-DD) with real zeros.
export function fillDays(rows = [], from, to) {
  const byDay = new Map(rows.map((r) => [String(r.period).slice(0, 10), r]));
  const out = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push(byDay.get(day) || { period: day, orders: 0, sales: 0 });
  }
  return out;
}

// Column heights (0..100) for the mini chart; the tallest bar is 100, empty periods keep a 0 height.
export function chartBars(rows = [], key = 'sales') {
  const max = Math.max(0, ...rows.map((r) => Number(r[key]) || 0));
  return rows.map((r) => ({ period: r.period, value: Number(r[key]) || 0, orders: r.orders || 0, height: max > 0 ? Math.round(((Number(r[key]) || 0) / max) * 100) : 0 }));
}
