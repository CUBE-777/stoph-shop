// Admin PWA helpers. Everything here is loaded ONLY by the lazy admin chunk: the storefront never registers a worker or a manifest.
export const ADMIN_SCOPE = '/admin/';
export const SW_URL = '/admin-sw.js';
export const MANIFEST_URL = '/admin.webmanifest';

export const isStandalone = () =>
  (typeof window !== 'undefined') && ((window.matchMedia?.('(display-mode: standalone)').matches) || window.navigator.standalone === true);

// iPhone/iPad (incl. iPadOS that reports as a Mac with touch). iOS has no install prompt: it needs "Add to Home Screen".
export function isIos(nav = typeof navigator !== 'undefined' ? navigator : {}) {
  const ua = nav.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1);
}

// The manifest is attached only while /admin is open, so the shop itself is never offered as an installable app.
export function attachManifest(doc = document) {
  const added = [];
  const add = (tag, attrs) => { const el = doc.createElement(tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); doc.head.appendChild(el); added.push(el); };
  if (!doc.querySelector('link[rel="manifest"]')) add('link', { rel: 'manifest', href: MANIFEST_URL });
  if (!doc.querySelector('meta[name="apple-mobile-web-app-capable"]')) add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  if (!doc.querySelector('meta[name="mobile-web-app-capable"]')) add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  if (!doc.querySelector('meta[name="apple-mobile-web-app-title"]')) add('meta', { name: 'apple-mobile-web-app-title', content: 'Stoph Admin' });
  if (!doc.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')) add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'default' });
  return () => added.forEach((el) => el.remove());
}

// Registers the worker and reports a waiting update. Returns a cleanup + an applyUpdate() that activates it on demand.
export async function registerAdminSw(onUpdate) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) return null;
  const reg = await navigator.serviceWorker.register(SW_URL, { scope: ADMIN_SCOPE });
  const notify = () => { if (reg.waiting && navigator.serviceWorker.controller) onUpdate?.(reg); };
  notify();
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed') notify(); });
  });
  return reg;
}

// Activates the waiting worker, then reloads once. The Supabase session lives in localStorage, so the admin stays signed in.
export function applyUpdate(reg) {
  if (!reg?.waiting) return;
  let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!done) { done = true; window.location.reload(); } });
  reg.waiting.postMessage('SKIP_WAITING');
}

// On sign-out: wipe our (static-only) caches as defence in depth.
export async function clearAdminCaches() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration(ADMIN_SCOPE);
    reg?.active?.postMessage('CLEAR_CACHES');
    if (window.caches) await Promise.all((await caches.keys()).filter((k) => k.startsWith('stoph-admin-')).map((k) => caches.delete(k)));
  } catch { /* nothing to clear */ }
}
