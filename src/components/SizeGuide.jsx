import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext.jsx';
import { imageUrl } from '../lib/supabase.js';
import { DIMS, GIRTHS, inLimits, sizeStock, suggestSize, toNumber } from '../lib/sizeGuide.js';
import { optKey } from '../lib/variants.js';
import { IconClose, IconRuler } from './Icons.jsx';

export function SizeGuideButton({ onClick }) {
  const { t } = useSettings();
  return <button type="button" className="sg-open" aria-haspopup="dialog" onClick={onClick}><IconRuler width={18} height={18} />{t('sg.open')}</button>;
}

const unit = (d) => (d === 'weight' ? 'sg.kg' : 'sg.cm');

// Stays mounted while closed, so typed measurements survive closing and a colour change. Nothing is stored or sent.
// colorKey: chosen colour (null = none yet). onChoose is only given when a size can be applied, and only runs on a click.
export default function SizeGuide({ guide, open, onClose, variants, colorKey, needsColor, selected, onChoose }) {
  const { t } = useSettings();
  const ref = useRef(null);
  const [form, setForm] = useState({});
  const [measures, setMeasures] = useState(null);
  const [invalid, setInvalid] = useState([]);
  useEffect(() => {
    const d = ref.current;
    if (!open || !d) return undefined;
    d.showModal();                       // native dialog: focus is trapped, Escape closes, focus returns to the opener
    document.body.classList.add('no-scroll');
    return () => { document.body.classList.remove('no-scroll'); d.close(); };
  }, [open]);

  const girths = GIRTHS.filter((d) => guide.sizes.some((s) => s[d]));
  const shownDims = DIMS.filter((d) => guide.sizes.some((s) => s[d]));
  const imageOnly = guide.sizes.length === 0;          // no chart: just the picture, no height/weight form
  const stock = sizeStock(variants, colorKey);
  const result = measures && suggestSize(guide.sizes, measures, stock);

  const submit = (e) => {
    e.preventDefault();
    const m = {}; const bad = [];
    for (const d of ['height', 'weight', ...girths]) {
      const raw = (form[d] || '').trim();
      if (!raw && GIRTHS.includes(d)) continue;
      const n = toNumber(raw);
      if (inLimits(d, n)) m[d] = n; else bad.push(d);
    }
    setInvalid(bad); setMeasures(bad.length ? null : m);
  };
  const field = (d) => (
    <label key={d} className="sg-field">
      <span>{t(`sg.${d}`)}</span>
      <span className="sg-input">
        <input inputMode="decimal" autoComplete="off" maxLength={6} value={form[d] || ''} aria-invalid={invalid.includes(d) || undefined}
          onChange={(e) => { setForm({ ...form, [d]: e.target.value }); setMeasures(null); setInvalid([]); }} />
        <small>{t(unit(d))}</small>
      </span>
    </label>
  );
  // applying a size is offered only for an in-stock size, and only the shopper's click applies it
  const choose = (size) => {
    if (!onChoose || (needsColor && colorKey == null) || !onChoose.has(size)) return null;
    if (selected === optKey(size)) return <p className="sg-note ok">{t('sg.selected')}</p>;
    return <button type="button" className="btn btn-primary" onClick={() => { onChoose.apply(size); onClose(); }}>{t('sg.choose')} <bdi>{size}</bdi></button>;
  };

  return (
    <dialog ref={ref} className={`sg-dialog${imageOnly ? ' image-only' : ''}`} aria-labelledby="sg-title" onClose={() => { if (open && !ref.current.open) onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && (
        <div className="sg-panel">
          <header className="sg-head">
            <h2 id="sg-title">{t('sg.title')}</h2>
            <button type="button" className="sg-x" onClick={onClose} aria-label={t('sg.close')}><IconClose /></button>
          </header>
          {imageOnly ? <img className="sg-only" src={imageUrl(guide.image)} alt={t('sg.imageAlt')} /> : (
          <div className="sg-body">
            <section className="sg-finder" aria-labelledby="sg-finder-h">
              <h3 id="sg-finder-h">{t('sg.finder')}</h3>
              <p className="hint">{t('sg.finderHint')}</p>
              <form onSubmit={submit} noValidate>
                <div className="sg-fields">{['height', 'weight'].map(field)}</div>
                {girths.length > 0 && <details className="sg-more"><summary>{t('sg.more')}</summary><div className="sg-fields">{girths.map(field)}</div></details>}
                <button type="submit" className="btn btn-primary btn-block">{t('sg.submit')}</button>
              </form>
              <div aria-live="polite">
                {invalid.length > 0 && <p className="bad">{t('sg.invalid')}</p>}
                {result?.status === 'none' && <p className="sg-result">{t('sg.none')}</p>}
                {result?.size && (
                  <div className="sg-result">
                    <p className="sg-label">{t(result.status === 'exact' ? 'sg.exact' : 'sg.close_fit')}</p>
                    <p className="sg-size"><bdi>{result.size}</bdi></p>
                    {!result.available && <p className="sg-note bad">{t(needsColor && colorKey != null ? 'sg.soldOutColor' : 'sg.soldOut')}</p>}
                    {result.available && needsColor && colorKey == null && <p className="sg-note">{t('sg.pickColor')}</p>}
                    {result.available && choose(result.size)}
                    {result.alternative && <><p className="sg-note">{t(`sg.${result.alternative.fit}`)} <strong><bdi>{result.alternative.size}</bdi></strong></p>{choose(result.alternative.size)}</>}
                    <p className="hint">{t('sg.estimate')}</p>
                  </div>
                )}
              </div>
            </section>
            <section className="sg-how">
              <h3>{t('sg.how')}</h3>
              {guide.image && <img src={imageUrl(guide.image)} alt={t('sg.imageAlt')} loading="lazy" />}
              <p>{t('sg.howText')}</p>
            </section>
            <section className="sg-chart">
              <h3>{t('sg.chart')}</h3>
              <div className="sg-scroll" tabIndex={0} role="region" aria-label={t('sg.chart')}>
                <table>
                  <thead><tr><th scope="col">{t('sg.size')}</th>{shownDims.map((d) => <th key={d} scope="col">{t(`sg.${d}`)} <small>({t(unit(d))})</small></th>)}</tr></thead>
                  <tbody>
                    {guide.sizes.map((s) => {
                      const off = stock && !stock(s.name);
                      return (
                        <tr key={s.name} className={`${result?.size === s.name ? 'hit' : ''}${off ? ' off' : ''}`} aria-current={result?.size === s.name ? 'true' : undefined}>
                          <th scope="row"><bdi>{s.name}</bdi>{off && <small>{t('sg.oos')}</small>}</th>
                          {shownDims.map((d) => <td key={d}>{s[d] ? <span dir="ltr">{s[d][0]}–{s[d][1]}</span> : '—'}</td>)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
          )}
        </div>
      )}
    </dialog>
  );
}
