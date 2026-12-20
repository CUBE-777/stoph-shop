import { useEffect, useState } from 'react';

// True when the visitor asked the OS / browser for less motion. Used by JS-driven motion (smooth scroll, reveal).
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');

// One-shot reveal on scroll. Spread the result on the element: <section {...useReveal()}>.
// Without IntersectionObserver, or with reduced motion, nothing is hidden and nothing animates.
export function useReveal() {
  const enabled = typeof window !== 'undefined' && 'IntersectionObserver' in window && !reducedMotion();
  const [el, setEl] = useState(null);          // callback ref: sections that mount later (after data loads) are observed too
  const [seen, setSeen] = useState(!enabled);
  useEffect(() => {
    if (seen || !el) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [el, seen]);
  return { ref: setEl, className: enabled ? `reveal${seen ? ' is-in' : ''}` : undefined };
}

// ---- "fly to cart": a round thumbnail of the product arcs from the photo / buy button into the cart icon (Web Animations API, no library) ----
// Skipped with reduced motion, without WAAPI, or when no cart icon is on screen: the existing button + badge feedback still happens.
let flightUntil = 0;
export const flightDelay = () => Math.max(0, flightUntil - Date.now());     // useBump waits this long so the badge pops when the item LANDS

function cartTarget() {
  const mobile = !!window.matchMedia?.('(max-width: 799px)').matches;
  const list = [...document.querySelectorAll('[data-cart-target]')];
  if (mobile) list.sort((a, b) => Number(!!b.closest('.bottom-nav')) - Number(!!a.closest('.bottom-nav')));   // phones: the bottom nav never slides away
  for (const el of list) {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) continue;                           // display:none (e.g. the bottom nav on desktop) has no box
    const bar = el.closest('.top');                                         // the header may be sliding away: use its fully shown position
    const tf = bar ? getComputedStyle(bar).transform : 'none';
    const dy = tf && tf !== 'none' ? new DOMMatrixReadOnly(tf).m42 : 0;
    const top = r.top - dy;
    if (top >= 0 && top + r.height <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth) return { x: r.left + r.width / 2, y: top + r.height / 2 };
  }
  return null;
}

export function flyToCart(fromEl, imageUrl) {
  if (typeof document === 'undefined' || reducedMotion() || !fromEl || typeof Element.prototype.animate !== 'function') return false;
  if (document.querySelectorAll('.fly-dot').length >= 3) return false;     // rapid taps: never pile up elements
  const sr = fromEl.getBoundingClientRect();
  if (!(sr.width > 0) || sr.bottom < 0 || sr.top > window.innerHeight) return false;
  const to = cartTarget();
  if (!to) return false;
  window.dispatchEvent(new Event('stoph:show-header'));                     // Layout brings the header back so the cart icon is visible at landing
  const size = Math.round(Math.max(48, Math.min(140, Math.min(sr.width, sr.height))));
  const sx = sr.left + sr.width / 2; const sy = sr.top + sr.height / 2;
  const dx = to.x - sx; const dy = to.y - sy;
  const el = document.createElement('span');
  el.className = 'fly-dot'; el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('width', `${size}px`); el.style.setProperty('height', `${size}px`);
  el.style.setProperty('left', `${sx - size / 2}px`); el.style.setProperty('top', `${sy - size / 2}px`);
  if (imageUrl) el.style.setProperty('background-image', `url("${String(imageUrl).replace(/["\\\n\r]/g, '')}")`);
  document.body.appendChild(el);
  const DURATION = 720;
  const end = Math.max(0.12, 22 / size);
  const done = () => el.remove();
  const anim = el.animate([
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 70}px) scale(${Math.max(end, 0.62)})`, opacity: 1, offset: 0.45 },
    { transform: `translate(${dx}px, ${dy}px) scale(${end})`, opacity: 0.9 },
  ], { duration: DURATION, easing: 'cubic-bezier(.45,.05,.55,.95)' });
  anim.onfinish = done; anim.oncancel = done;
  setTimeout(done, DURATION + 800);                                         // safety net (background tab, throttled timers)
  flightUntil = Date.now() + DURATION;
  return true;
}
