import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext.jsx';
import { IconClose, IconPipette } from '../components/Icons.jsx';
import { averageRegion, dominantColors, nearestColorName, normalizeHex, rgbToHex } from '../lib/color.js';

const MAX_SIDE = 900;      // working resolution of the sampling canvas
const LOUPE = 15;          // pixels shown in the magnifier (odd)
const SIZES = [{ id: 'p', radius: 0 }, { id: 'm', radius: 2 }, { id: 'w', radius: 5 }];   // 1px, 5×5, 11×11

// Eyedropper dialog: click (or drag) on the product photo to take its colour.
// Professional details: the colour is the AVERAGE of a small square (not one noisy pixel), a magnifier follows the pointer,
// the photo's dominant colours are suggested (studio background ignored), and Chrome/Edge's native screen eyedropper is offered when present.
export default function ColorPickerDialog({ images, initial, onApply, onClose }) {
  const { t, lang } = useSettings();
  const [idx, setIdx] = useState(0);
  const [color, setColor] = useState(normalizeHex(initial) || '');
  const [hover, setHover] = useState('');
  const [palette, setPalette] = useState([]);
  const [status, setStatus] = useState('loading');           // loading | ready | blocked | error
  const [size, setSize] = useState('m');
  const canvasRef = useRef(null), loupeRef = useRef(null), boxRef = useRef(null), dialogRef = useRef(null), down = useRef(false);
  const hasNative = typeof window !== 'undefined' && 'EyeDropper' in window;

  // modal behaviour: focus in, Escape out, focus back, page behind does not scroll
  useEffect(() => {
    const prev = document.activeElement;
    dialogRef.current?.focus();
    document.body.classList.add('no-scroll');
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('no-scroll'); prev?.focus?.(); };
  }, []); // eslint-disable-line

  // draw the chosen photo on the canvas and read its palette
  useEffect(() => {
    const src = images[idx]?.src;
    if (!src) { setStatus('error'); return undefined; }
    let dead = false;
    setStatus('loading'); setPalette([]);
    const img = new Image();
    img.crossOrigin = 'anonymous';          // Supabase public buckets answer with CORS headers, so the canvas stays readable
    img.onload = () => {
      if (dead) return;
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = canvasRef.current;
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, c.width, c.height);
      try {
        const d = ctx.getImageData(0, 0, c.width, c.height);
        setPalette(dominantColors(d.data, d.width, d.height, 6));
        setStatus('ready');
      } catch { setStatus('blocked'); }     // tainted canvas: the image host sends no CORS headers
    };
    img.onerror = () => { if (!dead) setStatus('error'); };
    img.src = src;
    return () => { dead = true; };
  }, [idx, images]);

  const sample = (e) => {
    const c = canvasRef.current;
    if (!c || status !== 'ready') return null;
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * c.width, y = ((e.clientY - r.top) / r.height) * c.height;
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) return null;
    const radius = SIZES.find((s) => s.id === size).radius;
    const w = radius * 2 + 1;
    const x0 = Math.max(0, Math.floor(x) - radius), y0 = Math.max(0, Math.floor(y) - radius);
    const bw = Math.min(c.width - x0, w), bh = Math.min(c.height - y0, w);
    try {
      const d = c.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, bw, bh);
      const avg = averageRegion(d.data, bw, bh, Math.floor(x) - x0, Math.floor(y) - y0, radius);
      drawLoupe(x, y, e, r);
      return avg ? rgbToHex(avg) : null;
    } catch { setStatus('blocked'); return null; }
  };

  // magnifier: a LOUPE×LOUPE pixel window around the pointer, drawn big with a centre marker
  const drawLoupe = (x, y, e, rect) => {
    const l = loupeRef.current, c = canvasRef.current, box = boxRef.current;
    if (!l || !c || !box) return;
    const g = l.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, l.width, l.height);
    const h = (LOUPE - 1) / 2;
    g.drawImage(c, Math.floor(x) - h, Math.floor(y) - h, LOUPE, LOUPE, 0, 0, l.width, l.height);
    const cell = l.width / LOUPE;
    g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(h * cell, h * cell, cell, cell);
    g.lineWidth = 1; g.strokeStyle = '#000'; g.strokeRect(h * cell - 1, h * cell - 1, cell + 2, cell + 2);
    const b = box.getBoundingClientRect();
    const lx = Math.min(Math.max(e.clientX - b.left - l.offsetWidth / 2, 0), b.width - l.offsetWidth);
    const above = e.clientY - b.top > l.offsetHeight + 40;
    l.style.transform = `translate(${lx}px, ${above ? e.clientY - b.top - l.offsetHeight - 28 : e.clientY - b.top + 28}px)`;
  };

  const onDown = (e) => { down.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); const h = sample(e); if (h) { setColor(h); setHover(h); } };
  const onMove = (e) => { const h = sample(e); if (h) { setHover(h); if (down.current) setColor(h); } };
  const onUp = () => { down.current = false; };
  const native = async () => { try { const r = await new window.EyeDropper().open(); setColor(normalizeHex(r.sRGBHex) || color); } catch { /* cancelled */ } };

  const hexOk = normalizeHex(color);
  const name = hexOk ? nearestColorName(hexOk) : null;
  const shown = hover && status === 'ready' ? hover : hexOk;

  return (
    <div className="cp-overlay" role="presentation">
      <button type="button" className="cp-backdrop" aria-label={t('common.cancel')} onClick={onClose} tabIndex={-1} />
      <div className="cp-dialog" role="dialog" aria-modal="true" aria-labelledby="cp-title" tabIndex={-1} ref={dialogRef}>
        <div className="row"><h2 id="cp-title">{t('admin.cp.title')}</h2><button type="button" className="btn btn-ghost" onClick={onClose} aria-label={t('gallery.close')}><IconClose /></button></div>
        <p className="hint">{t('admin.cp.help')}</p>

        {images.length > 1 && (
          <div className="cp-thumbs" role="group" aria-label={t('admin.images')}>
            {images.map((im, i) => (
              <button key={im.key} type="button" className={i === idx ? 'active' : ''} aria-pressed={i === idx} onClick={() => setIdx(i)}><img src={im.src} alt="" /></button>
            ))}
          </div>
        )}

        {images.length === 0 && <p className="state">{t('admin.cp.noImages')}</p>}
        {images.length > 0 && (
          <div className="cp-stage" ref={boxRef}>
            <canvas ref={canvasRef} className={`cp-canvas${status === 'ready' ? ' ready' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
              onPointerLeave={() => setHover('')} aria-label={t('admin.cp.canvas')} role="img" />
            <canvas ref={loupeRef} className={`cp-loupe${status === 'ready' && hover ? ' on' : ''}`} width={120} height={120} aria-hidden="true" />
            {status === 'loading' && <p className="state" role="status">{t('common.loading')}</p>}
            {(status === 'blocked' || status === 'error') && <p className="bad" role="alert">{t(status === 'blocked' ? 'admin.cp.blocked' : 'admin.cp.loadError')}</p>}
          </div>
        )}

        <div className="cp-tools">
          <div className="cp-seg" role="group" aria-label={t('admin.cp.area')}>
            {SIZES.map((s) => <button key={s.id} type="button" aria-pressed={size === s.id} className={size === s.id ? 'active' : ''} onClick={() => setSize(s.id)}>{t(`admin.cp.area.${s.id}`)}</button>)}
          </div>
          {hasNative && <button type="button" className="btn" onClick={native}><IconPipette width={18} height={18} /> {t('admin.cp.screen')}</button>}
        </div>

        {palette.length > 0 && (
          <div className="cp-palette"><span className="muted">{t('admin.cp.suggested')}</span>
            {palette.map((c) => <button key={c.hex} type="button" className={`cp-chip${c.hex === hexOk ? ' active' : ''}`} style={{ '--sw': c.hex }} title={c.hex} aria-label={c.hex} onClick={() => setColor(c.hex)} />)}
          </div>
        )}

        <div className="cp-result">
          <span className="cp-preview" style={{ '--sw': shown || 'transparent' }} aria-hidden="true" />
          <label className="inline">{t('admin.v.color')}
            <input type="text" dir="ltr" value={color} onChange={(e) => setColor(e.target.value)} placeholder="#000000" maxLength={7} aria-invalid={color !== '' && !hexOk} />
          </label>
          <input type="color" aria-label={t('admin.v.color')} value={hexOk || '#000000'} onChange={(e) => setColor(e.target.value)} />
          {name && <span className="muted">{t('admin.cp.name')}: <strong>{name[lang === 'fr' ? 'fr' : 'ar']}</strong></span>}
        </div>

        <div className="row">
          <button type="button" className="btn btn-primary" disabled={!hexOk} onClick={() => onApply({ hex: hexOk, name })}>{t('admin.cp.apply')}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </div>
    </div>
  );
}
