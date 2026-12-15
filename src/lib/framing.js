// Pure helpers for photo framing (no DOM: unit-tested in Node).
// A photo always FILLS its frame (object-fit: cover). Framing says which part stays visible:
//   x, y  : 0..100 (%) — focus point. 50/50 = centred. For a tall photo in a square frame, y decides which band is kept (0 = top).
//   zoom  : 1..4       — 1 just fills the frame; larger enlarges around the focus point.
export const FRAME_DEFAULT = { x: 50, y: 50, zoom: 1 };
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 100) / 100;

// Accepts a DB row (focus_x / focus_y / zoom), an already normalised frame ({ x, y, zoom }) or nothing -> always a valid frame.
export function normFrame(src) {
  const s = src || {};
  return {
    x: r2(clamp(num(s.focus_x ?? s.x, 50), 0, 100)),
    y: r2(clamp(num(s.focus_y ?? s.y, 50), 0, 100)),
    zoom: r2(clamp(num(s.zoom, 1), ZOOM_MIN, ZOOM_MAX)),
  };
}
export const isDefaultFrame = (src) => { const f = normFrame(src); return f.x === 50 && f.y === 50 && f.zoom === 1; };

// DB row fields for saving.
export const frameToRow = (src) => { const f = normFrame(src); return { focus_x: f.x, focus_y: f.y, zoom: f.zoom }; };

// Inline style for the <img> that sits inside an overflow-hidden frame.
export function frameStyle(src) {
  const f = normFrame(src);
  const pos = `${f.x}% ${f.y}%`;
  return f.zoom > 1 ? { objectPosition: pos, transformOrigin: pos, transform: `scale(${f.zoom})` } : { objectPosition: pos };
}

// Dragging the photo by (dx, dy) screen pixels -> new focus. Exact for this model: the photo (cover size × zoom) is wider/taller
// than the frame by `over` px, and one focus point = over/100 px of movement. Axes with no overflow cannot move.
export function dragFrame(frame, dx, dy, box, nat) {
  const f = normFrame(frame);
  if (!(box?.w > 0 && box?.h > 0 && nat?.w > 0 && nat?.h > 0)) return f;
  const scale = Math.max(box.w / nat.w, box.h / nat.h) * f.zoom;
  const overX = nat.w * scale - box.w, overY = nat.h * scale - box.h;
  return normFrame({
    x: overX > 0.5 ? f.x - (dx * 100) / overX : f.x,
    y: overY > 0.5 ? f.y - (dy * 100) / overY : f.y,
    zoom: f.zoom,
  });
}
