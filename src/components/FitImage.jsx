import { useEffect, useRef, useState } from 'react';

// Photo inside a fixed frame. A picture whose shape matches the frame simply fills it. A picture that does NOT match
// (tall, wide, panoramic) is shown whole, and the empty rest of the frame is filled with a blurred, enlarged copy of the
// same picture, as on the big marketplaces. The blurred copy is only added when needed (one extra decode, same cached file).
// The frame size comes from the parent's CSS (className); this component only fills it.
export default function FitImage({ src, alt = '', className = '', imgClass = '', blur = 18, lazy = false, priority = false, onError, draggable }) {
  const box = useRef(null), img = useRef(null), last = useRef(src);
  const [st, setSt] = useState({ loaded: false, mismatch: false });

  const measure = () => {
    const el = img.current, b = box.current;
    if (!el || !b || !el.naturalWidth || !el.naturalHeight) return;
    const bw = b.clientWidth, bh = b.clientHeight;
    const mismatch = bw > 0 && bh > 0 ? Math.abs(el.naturalWidth / el.naturalHeight / (bw / bh) - 1) > 0.06 : false;
    setSt({ loaded: true, mismatch });
  };
  useEffect(() => {
    if (last.current !== src) { last.current = src; setSt({ loaded: false, mismatch: false }); }
    if (img.current?.complete && img.current.naturalWidth) measure();   // already cached: the load event may have fired before we listened
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span ref={box} className={`fit${st.loaded ? ' is-loaded' : ''}${st.mismatch ? ' is-mismatch' : ''}${className ? ` ${className}` : ''}`} style={{ '--fit-blur': `${blur}px` }}>
      {st.mismatch && <img className="fit-bg" src={src} alt="" aria-hidden="true" decoding="async" draggable={false} />}
      <img ref={img} className={`fit-fg${imgClass ? ` ${imgClass}` : ''}`} src={src} alt={alt} decoding="async" loading={lazy ? 'lazy' : undefined}
        fetchpriority={priority ? 'high' : undefined} draggable={draggable} onLoad={measure} onError={onError} />
    </span>
  );
}
