import { useEffect, useState } from 'react';
import { useSettings } from '../context/SettingsContext.jsx';
import { IconClose, IconPipette } from '../components/Icons.jsx';
import { imageUrl } from '../lib/supabase.js';
import { ALLOWED_IMAGES } from '../services/admin.js';
import ImageStats from './ImageStats.jsx';
import { cssColor, nearestColorName, normalizeHex } from '../lib/color.js';
import { optKey } from '../lib/variants.js';
import { addSizes, groupVariants, parseSizes, removeGroup, removeRow, setRow, syncSizes } from '../lib/variantGroups.js';

const PRESETS = [
  { id: 'a', label: 'S – XL', sizes: ['S', 'M', 'L', 'XL'] },
  { id: 'b', label: 'XS – XXL', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  { id: 'c', label: '36 – 46', sizes: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'] },
];

// Hex field with a local draft: the colour only changes once the text is a complete colour, so typing never "loses" the group or its photos.
function ColorInput({ value, label, onCommit }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input dir="ltr" value={draft} aria-label={label} placeholder="#000000" maxLength={20}
      onChange={(e) => { setDraft(e.target.value); const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v) && optKey(v) !== optKey(value)) onCommit(v.toLowerCase()); }}
      onBlur={() => { const c = normalizeHex(draft) || (cssColor(draft) ? draft.trim().toLowerCase() : null); if (c) { if (optKey(c) !== optKey(value)) onCommit(c); else setDraft(value); } else setDraft(value); }} />
  );
}

function SizeAdder({ onAdd }) {
  const { t } = useSettings();
  const [draft, setDraft] = useState('');
  const submit = () => { const list = parseSizes(draft); if (list.length) onAdd(list); setDraft(''); };
  return (
    <div className="cv-add">
      <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('admin.cv.sizesPlaceholder')} aria-label={t('admin.cv.sizesPlaceholder')} dir="ltr"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} />
      <button type="button" className="btn" onClick={submit} disabled={!draft.trim()}>{t('admin.cv.addSizes')}</button>
    </div>
  );
}

// Colours → sizes → photos, the way the big stores organise a product. Under the hood these are still flat product_variants rows.
export default function ColorsEditor({ variants, images, onVariants, onImages, onAddFiles, onRemoveImage, onRename, onPickColor, onNewColor }) {
  const { t, lang } = useSettings();
  const groups = groupVariants(variants);
  const [sizeOnly, setSizeOnly] = useState(false);
  const nameOf = (g) => (g.color.startsWith('#') ? nearestColorName(g.color)?.[lang === 'fr' ? 'fr' : 'ar'] : g.color) || '';

  const removeColor = (g) => {
    const own = images.filter((im) => optKey(im.color) === g.key).length;
    if (own && !window.confirm(t('admin.cv.removeConfirm'))) return;
    onImages(images.map((im) => (optKey(im.color) === g.key ? { ...im, color: null } : im)));   // photos are kept, they become general
    onVariants(removeGroup(variants, g.key));
  };

  const shown = groups.length === 0 && sizeOnly ? [{ key: '', color: '', rows: [] }] : groups;
  return (
    <div className="cv">
      {shown.length === 0 && <p className="hint">{t('admin.cv.empty')}</p>}
      {shown.map((g, gi) => {
        const own = images.map((im, idx) => ({ im, idx })).filter((x) => optKey(x.im.color) === g.key);
        return (
          <section className="cv-card" key={gi} aria-label={nameOf(g) || t('admin.cv.noColor')}>
            <div className="cv-head">
              {g.key !== '' ? (
                <>
                  <button type="button" className="cp-swatch cv-sw" style={{ '--sw': cssColor(g.color) || 'transparent' }} onClick={() => onPickColor(g.key)} title={t('admin.cp.open')} aria-label={t('admin.cp.open')}><IconPipette width={18} height={18} /></button>
                  <ColorInput value={g.color} label={t('admin.v.color')} onCommit={(hex) => onRename(g.key, hex)} />
                  <input type="color" className="cv-native" aria-label={t('admin.v.color')} value={normalizeHex(g.color) || '#000000'} onChange={(e) => onRename(g.key, e.target.value.toLowerCase())} />
                  <strong className="cv-name">{nameOf(g)}</strong>
                  <button type="button" className="btn btn-ghost" onClick={() => removeColor(g)}>{t('admin.cv.removeColor')}</button>
                </>
              ) : <strong>{t('admin.cv.noColor')}</strong>}
            </div>

            {g.key !== '' && (
              <div className="cv-photos">
                <span className="muted">{t('admin.cv.photos')}</span>
                {own.map(({ im, idx }) => (
                  <span className="cv-thumb" key={im.id || im.key || im.preview}>
                    <img src={im.preview || imageUrl(im.path)} alt="" />
                    <ImageStats im={im} compact />
                    <button type="button" aria-label={t('common.delete')} onClick={() => onRemoveImage(idx)}><IconClose width={14} height={14} /></button>
                  </span>
                ))}
                <label className="btn file-btn">{t('admin.cv.addPhotos')}
                  <input type="file" accept={ALLOWED_IMAGES.join(',')} multiple onChange={(e) => { onAddFiles(e.target.files, g.key); e.target.value = ''; }} />
                </label>
              </div>
            )}

            <div className="cv-sizes">
              <span className="muted">{t('admin.cv.sizes')}</span>
              <ul className="cv-chips">
                {g.rows.filter((r) => String(r.v.size || '').trim()).map(({ v, index }) => (
                  <li key={v.id || `n${index}`} className={`cv-chip${v.is_available ? '' : ' off'}`}>
                    <button type="button" aria-pressed={!!v.is_available} title={t('admin.cv.toggle')} onClick={() => onVariants(setRow(variants, index, { is_available: !v.is_available }))}>{v.size}</button>
                    <button type="button" aria-label={`${t('common.delete')} ${v.size}`} onClick={() => onVariants(removeRow(variants, index))}><IconClose width={12} height={12} /></button>
                  </li>
                ))}
              </ul>
              <SizeAdder onAdd={(list) => onVariants(addSizes(variants, g.key, list))} />
              <div className="cv-presets">
                {PRESETS.map((p) => <button key={p.id} type="button" className="btn btn-ghost" onClick={() => onVariants(addSizes(variants, g.key, p.sizes))}>{p.label}</button>)}
                {groups.length > 1 && <button type="button" className="btn btn-ghost" onClick={() => onVariants(syncSizes(variants, g.key))}>{t('admin.cv.syncSizes')}</button>}
              </div>
              <small className="hint">{t('admin.cv.toggleHint')}</small>
            </div>
          </section>
        );
      })}
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={onNewColor}><IconPipette width={18} height={18} /> {t('admin.cv.addColor')}</button>
        {groups.length === 0 && !sizeOnly && <button type="button" className="btn btn-ghost" onClick={() => setSizeOnly(true)}>{t('admin.cv.sizesOnly')}</button>}
      </div>
    </div>
  );
}
