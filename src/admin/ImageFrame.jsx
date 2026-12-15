import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext.jsx';
import FitImage from '../components/FitImage.jsx';
import { IconClose } from '../components/Icons.jsx';
import { FRAME_DEFAULT, ZOOM_MAX, ZOOM_MIN, dragFrame, normFrame } from '../lib/framing.js';

// "Adjust photo" dialog. The photo always fills the frame; here the admin chooses which part stays visible:
// drag the photo (or use the sliders / arrow keys) and zoom. The previews use the SAME component as the shop, so what you see is what customers get.
export default function ImageFrameDialog({ src, value, onApply, onClose }) {
  const { t } = useSettings();
  const [f, setF] = useState(() => normFrame(value));
  const [nat, setNat] = useState(null);
  const stage = useRef(null), dialogRef = useRef(null), drag = useRef(null);

  useEffect(() => {
    const prev = document.activeElement;
    dialogRef.current?.focus();
    document.body.classList.add('no-scroll');
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('no-scroll'); prev?.focus?.(); };
  }, [onClose]);

  useEffect(() => {          // natural size of the photo: needed to turn a drag in pixels into a focus change
    const im = new Image();
    im.onload = () => setNat({ w: im.naturalWidth, h: im.naturalHeight });
    im.src = src;
  }, [src]);

  const set = (p) => setF((cur) => normFrame({ ...cur, ...p }));
  const onDown = (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, f }; };
  const onMove = (e) => {
    const d = drag.current; if (!d || !stage.current) return;
    const b = stage.current.getBoundingClientRect();
    setF(dragFrame(d.f, e.clientX - d.x, e.clientY - d.y, { w: b.width, h: b.height }, nat));
  };
  const onUp = () => { drag.current = null; };
  const onKey = (e) => {
    const step = e.shiftKey ? 10 : 2;
    const m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!m) return;
    e.preventDefault(); set({ x: f.x + m[0], y: f.y + m[1] });
  };

  return (
    <div className="cp-overlay" role="presentation">
      <button type="button" className="cp-backdrop" aria-label={t('common.cancel')} onClick={onClose} tabIndex={-1} />
      <div className="cp-dialog fr-dialog" role="dialog" aria-modal="true" aria-labelledby="fr-title" tabIndex={-1} ref={dialogRef}>
        <div className="row"><h2 id="fr-title">{t('admin.fr.title')}</h2><button type="button" className="btn btn-ghost" onClick={onClose} aria-label={t('gallery.close')}><IconClose /></button></div>
        <p className="hint">{t('admin.fr.help')}</p>

        <div className="fr-body">
          <div className="fr-stage" ref={stage} tabIndex={0} role="group" aria-label={t('admin.fr.stage')} onKeyDown={onKey}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <FitImage src={src} frame={f} className="fr-fit" draggable={false} />
          </div>

          <div className="fr-side">
            <label className="fr-ctl">{t('admin.fr.x')} <output>{Math.round(f.x)}%</output>
              <input type="range" min="0" max="100" step="1" value={f.x} onChange={(e) => set({ x: e.target.value })} /></label>
            <label className="fr-ctl">{t('admin.fr.y')} <output>{Math.round(f.y)}%</output>
              <input type="range" min="0" max="100" step="1" value={f.y} onChange={(e) => set({ y: e.target.value })} /></label>
            <label className="fr-ctl">{t('admin.fr.zoom')} <output>{f.zoom.toFixed(2)}×</output>
              <input type="range" min={ZOOM_MIN} max={ZOOM_MAX} step="0.05" value={f.zoom} onChange={(e) => set({ zoom: e.target.value })} /></label>
            <div className="fr-previews" aria-label={t('admin.fr.previews')}>
              <figure><FitImage src={src} frame={f} className="fr-p fr-p-card" /><figcaption>{t('admin.fr.pCard')}</figcaption></figure>
              <figure><FitImage src={src} frame={f} className="fr-p fr-p-hero" /><figcaption>{t('admin.fr.pHero')}</figcaption></figure>
              <figure><FitImage src={src} frame={f} className="fr-p fr-p-thumb" /><figcaption>{t('admin.fr.pThumb')}</figcaption></figure>
            </div>
          </div>
        </div>

        <div className="row">
          <button type="button" className="btn btn-primary" onClick={() => onApply(f)}>{t('admin.fr.apply')}</button>
          <button type="button" className="btn btn-ghost" onClick={() => setF({ ...FRAME_DEFAULT })}>{t('admin.fr.reset')}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </div>
    </div>
  );
}
