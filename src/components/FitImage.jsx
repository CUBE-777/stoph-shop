import { useEffect, useRef, useState } from 'react';
import { frameStyle } from '../lib/framing.js';

// Photo inside a fixed frame. The photo ALWAYS fills the whole frame (object-fit: cover), whatever its own shape.
// `frame` (a product_images row, or { x, y, zoom }) says which part stays visible: focus point + zoom, set per photo by the admin.
// The frame size comes from the parent's CSS (className); this component only fills it.
export default function FitImage({ src, alt = '', className = '', imgClass = '', frame, lazy = false, priority = false, onError, draggable }) {
  const img = useRef(null), last = useRef(src);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (last.current !== src) { last.current = src; setLoaded(false); }
    if (img.current?.complete && img.current.naturalWidth) setLoaded(true);   // already cached: the load event may have fired before we listened
  }, [src]);

  return (
    <span className={`fit${loaded ? ' is-loaded' : ''}${className ? ` ${className}` : ''}`}>
      <img ref={img} className={`fit-fg${imgClass ? ` ${imgClass}` : ''}`} src={src} alt={alt} style={frameStyle(frame)} decoding="async" loading={lazy ? 'lazy' : undefined}
        fetchpriority={priority ? 'high' : undefined} draggable={draggable} onLoad={() => setLoaded(true)} onError={onError} />
    </span>
  );
}
