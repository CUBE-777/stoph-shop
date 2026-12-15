// Pure helpers for product-image optimisation (no DOM, so they can be unit-tested in Node).
// The bucket only accepts JPEG/PNG/WebP up to 5 MB (storage policy, not changed here), so other formats are refused, never converted blindly.

export const IMAGE_TARGET_BYTES = 400 * 1024;          // aim for < 400 KB
export const IMAGE_MAX_DIM = 1600;                     // longest side
export const IMAGE_START_QUALITY = 0.82;
export const IMAGE_MIN_QUALITY = 0.6;                  // never go below this: avoids visibly degraded photos
export const IMAGE_MIN_DIM = 1200;                     // last-resort downscale never goes below this
export const IMAGE_MAX_INPUT_BYTES = 25 * 1024 * 1024; // raw files above this are refused (phone photos are often 5-12 MB)
export const IMAGE_MAX_OUTPUT_BYTES = 5 * 1024 * 1024; // bucket file_size_limit
export const IMAGE_MAX_PIXELS = 100e6;                 // decoding beyond this risks crashing mobile browsers

export const STORABLE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// -> 'ok' | 'svg' | 'gif' | 'unsupported'. SVG/GIF are not converted (rasterising would break vectors/animation).
export function classifyImageType(type) {
  const t = String(type || '').toLowerCase();
  if (STORABLE_TYPES.includes(t)) return 'ok';
  if (t === 'image/svg+xml') return 'svg';
  if (t === 'image/gif') return 'gif';
  return 'unsupported';
}

// Quality steps from the start value down to the floor (4 steps by default: .82, .74, .66, .60).
export function qualityLadder(start = IMAGE_START_QUALITY, min = IMAGE_MIN_QUALITY, steps = 4) {
  const out = [];
  for (let i = 0; i < steps; i += 1) out.push(Math.round((start - ((start - min) * i) / (steps - 1)) * 100) / 100);
  return [...new Set(out)];
}

// Already optimised = WebP that fits the size/dimension targets. Re-encoding it only loses quality.
export function isAlreadyOptimized({ type, size, width, height }, { max = IMAGE_MAX_DIM, target = IMAGE_TARGET_BYTES } = {}) {
  return type === 'image/webp' && size <= target && Math.max(width, height) <= max;
}

export const savingPercent = (before, after) => (before > 0 && after < before ? Math.round((1 - after / before) * 100) : 0);

export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// Decide between the encoded candidate and the original file. Returns 'candidate' | 'original'.
// The original is kept only when it is a storable type, within the dimension limit and the candidate is not smaller.
export function pickOutput({ originalSize, originalType, originalWithinLimits }, candidate) {
  if (!candidate || candidate.type !== 'image/webp') return 'original';          // browser could not encode WebP
  if (candidate.size >= originalSize && STORABLE_TYPES.includes(originalType) && originalWithinLimits) return 'original';
  return 'candidate';
}

// Image-upload error -> translation key suffix (admin.img.err.<code>).
export const IMAGE_ERRORS = ['type', 'svg', 'gif', 'tooLarge', 'unreadable', 'tooBig'];
