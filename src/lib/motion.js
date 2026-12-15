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
