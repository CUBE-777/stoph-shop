import { useState } from 'react';
import { useSettings } from '../context/SettingsContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { optimizeImage } from '../lib/image.js';
import { IMAGE_MAX_INPUT_BYTES, classifyImageType } from '../lib/imagePlan.js';
import { imageUrl } from '../lib/supabase.js';
import { DIMS, MAX_SIZES, emptyRow } from '../lib/sizeGuide.js';
import { optKey } from '../lib/variants.js';
import { ALLOWED_IMAGES, sizeGuideReady } from '../services/admin.js';

// value = { enabled, rows, image: stored path | null, file, preview, processing }
export default function SizeGuideEditor({ value, onChange, variantSizes }) {
  const { t } = useSettings();
  const ready = useAsync(sizeGuideReady, []);
  const [err, setErr] = useState(null);
  if (ready.data === false) return <fieldset><legend>{t('admin.sg.legend')}</legend><p className="notice">{t('admin.sg.migration')}</p></fieldset>;

  const { enabled, rows } = value;
  const patch = (p) => onChange((cur) => ({ ...cur, ...p }));
  const setRow = (i, p) => patch({ rows: rows.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const move = (i, d) => { const n = [...rows]; [n[i], n[i + d]] = [n[i + d], n[i]]; patch({ rows: n }); };
  const missing = variantSizes.filter((s) => !rows.some((r) => optKey(r.name) === optKey(s)));
  const preview = value.preview || (value.image ? imageUrl(value.image) : null);

  const pickImage = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const kind = classifyImageType(f.type);
    const bad = kind !== 'ok' ? (kind === 'unsupported' ? 'type' : kind) : f.size > IMAGE_MAX_INPUT_BYTES ? 'tooLarge' : null;
    if (bad) { setErr(t(`admin.img.err.${bad}`)); return; }
    setErr(null); patch({ processing: true });
    try {
      const { file } = await optimizeImage(f);
      patch({ file, preview: URL.createObjectURL(file), processing: false });
    } catch (x) { patch({ processing: false }); setErr(t(`admin.img.err.${x.code || 'unreadable'}`)); }
  };

  return (
    <fieldset className="sg-admin">
      <legend>{t('admin.sg.legend')}</legend>
      <label className="inline"><input type="checkbox" checked={enabled} onChange={(e) => patch({ enabled: e.target.checked })} /> {t('admin.sg.enable')}</label>
      {enabled && (
        <>
          <p className="hint">{t('admin.sg.help')}</p>
          <ol className="sg-rows">
            {rows.map((r, i) => (
              <li key={i}>
                <div className="sg-row-head">
                  <input className="sg-name" aria-label={t('admin.sg.name')} placeholder={t('admin.sg.name')} value={r.name} maxLength={20} onChange={(e) => setRow(i, { name: e.target.value })} />
                  <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)}>{t('admin.sg.up')}</button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>{t('admin.sg.down')}</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ rows: rows.filter((_, j) => j !== i) })}>{t('common.delete')}</button>
                </div>
                <div className="sg-dims">
                  {DIMS.map((d) => (
                    <div key={d} className="sg-dim">
                      <span>{t(`sg.${d}`)} ({t(d === 'weight' ? 'sg.kg' : 'sg.cm')})</span>
                      {['Min', 'Max'].map((end) => (
                        <input key={end} inputMode="decimal" dir="ltr" maxLength={6} placeholder={t(`admin.sg.${end.toLowerCase()}`)} aria-label={`${r.name} ${t(`sg.${d}`)} ${t(`admin.sg.${end.toLowerCase()}`)}`}
                          value={r[`${d}${end}`]} onChange={(e) => setRow(i, { [`${d}${end}`]: e.target.value })} />
                      ))}
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <div className="sg-actions">
            <button type="button" className="btn" disabled={rows.length >= MAX_SIZES} onClick={() => patch({ rows: [...rows, emptyRow()] })}>{t('admin.sg.add')}</button>
            {missing.length > 0 && <button type="button" className="btn btn-ghost" onClick={() => patch({ rows: [...rows, ...missing.map((s) => emptyRow(s))].slice(0, MAX_SIZES) })}>{t('admin.sg.import')} ({missing.join('، ')})</button>}
          </div>
          <div className="field">
            <label htmlFor="sg-img">{t('admin.sg.image')}</label>
            {preview && <img className="sg-admin-img" src={preview} alt={t('sg.imageAlt')} />}
            <input id="sg-img" type="file" accept={ALLOWED_IMAGES.join(',')} onChange={pickImage} disabled={value.processing} />
            {value.processing && <small role="status">{t('admin.img.processing')}</small>}
            {preview && <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ image: null, file: null, preview: null })}>{t('admin.sg.removeImage')}</button>}
            {err && <p className="bad" role="alert">{err}</p>}
          </div>
        </>
      )}
    </fieldset>
  );
}
