// Client-side image preparation before upload: downscale (max 1600 px) and re-encode to WebP. Free (no paid Supabase transformations).
import { fitWithin } from './shop.js';
import {
  IMAGE_MAX_DIM, IMAGE_MAX_INPUT_BYTES, IMAGE_MAX_OUTPUT_BYTES, IMAGE_MAX_PIXELS, IMAGE_MIN_DIM, IMAGE_MIN_QUALITY, IMAGE_START_QUALITY,
  IMAGE_TARGET_BYTES, classifyImageType, isAlreadyOptimized, pickOutput, qualityLadder, savingPercent,
} from './imagePlan.js';

const toBlob = (canvas, quality) => new Promise((res) => canvas.toBlob(res, 'image/webp', quality));
const fail = (code) => Object.assign(new Error(code), { code });
const webpName = (name) => `${String(name || 'image').replace(/\.[^.]+$/, '')}.webp`;

// Product photos. Resolves { file, originalSize, finalSize, savedPercent, width, height, kept, overTarget } or rejects with Error(code):
//   svg | gif | type (not storable), tooLarge (> 25 MB / > 100 MP), unreadable (corrupt), tooBig (still > 5 MB after compression).
// kept: 'optimized' (re-encoded) | 'already' (WebP that already meets the targets) | 'original' (re-encoding would not make it smaller).
// Aspect ratio is always preserved; images smaller than `max` are never upscaled. EXIF orientation is applied by the decoder.
export async function optimizeImage(file, { max = IMAGE_MAX_DIM, quality = IMAGE_START_QUALITY, minQuality = IMAGE_MIN_QUALITY, target = IMAGE_TARGET_BYTES, onProgress } = {}) {
  const kind = classifyImageType(file?.type);
  if (kind !== 'ok') throw fail(kind === 'unsupported' ? 'type' : kind);
  if (file.size > IMAGE_MAX_INPUT_BYTES) throw fail('tooLarge');
  const result = (f, o) => ({ file: f, originalSize: file.size, finalSize: f.size, savedPercent: savingPercent(file.size, f.size), overTarget: f.size > target, ...o });

  if (typeof createImageBitmap !== 'function') {            // very old browser: cannot process, upload as is when the bucket accepts it
    if (file.size > IMAGE_MAX_OUTPUT_BYTES) throw fail('tooBig');
    return result(file, { width: 0, height: 0, kept: 'original' });
  }
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw fail('unreadable'); }
  const { width: w0, height: h0 } = bmp;
  onProgress?.(0.15);
  if (!(w0 > 0 && h0 > 0)) { bmp.close?.(); throw fail('unreadable'); }
  if (w0 * h0 > IMAGE_MAX_PIXELS) { bmp.close?.(); throw fail('tooLarge'); }

  if (isAlreadyOptimized({ type: file.type, size: file.size, width: w0, height: h0 }, { max, target })) {
    bmp.close?.();
    onProgress?.(1);
    return result(file, { width: w0, height: h0, kept: 'already' });
  }

  const canvas = document.createElement('canvas');
  let best = null; let bestDims = null;
  const attempt = async (dimMax, q) => {
    const d = fitWithin(w0, h0, dimMax);
    canvas.width = d.width; canvas.height = d.height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, d.width, d.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, d.width, d.height);
    const blob = await toBlob(canvas, q);
    if (blob && blob.type === 'image/webp' && (!best || blob.size < best.size)) { best = blob; bestDims = d; }
    return blob;
  };

  try {
    const ladder = qualityLadder(quality, minQuality);
    for (const [i, q] of ladder.entries()) {
      const blob = await attempt(max, q);
      onProgress?.(0.15 + (0.7 * (i + 1)) / (ladder.length + 1));
      if (!blob || blob.type !== 'image/webp') break;       // browser cannot encode WebP: stop trying
      if (blob.size <= target) break;
    }
    // Still above the target at the quality floor: one gentle downscale (never below 1200 px, never an upscale).
    if (best && best.size > target && Math.max(w0, h0) > IMAGE_MIN_DIM) {
      await attempt(Math.max(IMAGE_MIN_DIM, Math.round(Math.min(max, Math.max(w0, h0)) * 0.8)), Math.max(minQuality, 0.72));
    }
  } finally {
    bmp.close?.();
    canvas.width = 0; canvas.height = 0;                    // release the bitmap memory (matters on phones)
  }
  onProgress?.(0.95);

  const within = Math.max(w0, h0) <= max && file.size <= IMAGE_MAX_OUTPUT_BYTES;
  const out = pickOutput({ originalSize: file.size, originalType: file.type, originalWithinLimits: within }, best) === 'candidate' ? best : null;
  const outFile = out ? new File([out], webpName(file.name), { type: 'image/webp' }) : file;
  if (outFile.size > IMAGE_MAX_OUTPUT_BYTES) throw fail('tooBig');
  onProgress?.(1);
  const dims = out ? bestDims : fitWithin(w0, h0, max);
  return result(outFile, { width: out ? dims.width : w0, height: out ? dims.height : h0, kept: out ? 'optimized' : 'original' });
}

// Legacy single-pass helper used by the banner uploader (unchanged behaviour). Falls back to the original file on any problem.
export async function prepareImage(file, { max = 1600, quality = 0.82 } = {}) {
  try {
    if (!file?.type?.startsWith('image/') || typeof createImageBitmap !== 'function') return file;
    const bmp = await createImageBitmap(file);
    const { width, height } = fitWithin(bmp.width, bmp.height, max);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(bmp, 0, 0, width, height);
    bmp.close?.();
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', quality));
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;   // keep the original when it is already smaller
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
  } catch { return file; }
}
