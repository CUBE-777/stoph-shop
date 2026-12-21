import { useSettings } from '../context/SettingsContext.jsx';
import { colorName, optionAvailability, selectOption, visibleSizes } from '../lib/variants.js';
import { isLightColor } from '../lib/color.js';

// Radio-group keyboard behaviour: arrows move to the next enabled option and select it (direction follows RTL).
function onArrows(e, rtl) {
  const keys = { ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 };
  const d = keys[e.key];
  if (!d) return;
  const items = [...e.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)')];
  if (!items.length) return;
  const at = items.indexOf(document.activeElement);
  const next = items[(at + d + items.length) % items.length];
  e.preventDefault();
  next.focus();
  next.click();
}

// Colour circles + size squares, as on the big fashion/electronics stores:
//  - the chosen colour name is written next to the title, sold-out sizes stay visible but crossed out,
//  - picking a colour that does not come in the chosen size clears the size instead of guessing.
export default function VariantPicker({ variants, opts, sel, onChange, missing = [], shake = false, sizeAction = null }) {
  const { t, lang } = useSettings();
  const rtl = lang === 'ar';
  const av = optionAvailability(variants, opts, sel);
  const pick = (dim, key) => onChange(selectOption(variants, opts, sel, dim, key));
  const chosenColor = opts.colors.find((c) => c.key === sel.color);
  const sizes = visibleSizes(variants, opts, sel);   // only the sizes that exist in the chosen colour
  // roving tabindex: the selected option, otherwise the first enabled one
  const firstOn = (list) => list.findIndex(Boolean);

  return (
    <div className="options">
      {opts.colors.length > 0 && (
        <fieldset data-dim="color" className={`opt-group${shake && missing.includes('color') ? ' shake' : ''}`}>
          <legend>{t('product.color')}{chosenColor && <>: <strong className="opt-chosen">{colorName(chosenColor, lang)}</strong></>}</legend>
          <div className="opt-row" role="radiogroup" aria-label={t('product.color')} onKeyDown={(e) => onArrows(e, rtl)}>
            {opts.colors.map((c, i) => {
              const on = c.key === sel.color;
              const name = colorName(c, lang);
              const tab = on || (sel.color == null && i === firstOn(av.colors));
              return c.css ? (
                <button key={c.key} type="button" role="radio" aria-checked={on} disabled={!av.colors[i]} tabIndex={tab ? 0 : -1}
                  aria-label={`${name}${av.colors[i] ? '' : ` — ${t('product.unavailable')}`}`} title={name}
                  className={`swatch${on ? ' active' : ''}${av.colors[i] ? '' : ' off'}${isLightColor(c.css) ? ' light' : ''}`}
                  style={{ '--sw': c.css }} onClick={() => pick('color', c.key)}>
                  <span className="sw-dot" />
                </button>
              ) : (
                <button key={c.key} type="button" role="radio" aria-checked={on} disabled={!av.colors[i]} tabIndex={tab ? 0 : -1}
                  className={`size-btn txt${on ? ' active' : ''}${av.colors[i] ? '' : ' off'}`} onClick={() => pick('color', c.key)}>{name}</button>
              );
            })}
          </div>
        </fieldset>
      )}

      {opts.sizes.length > 0 && (
        <div className={sizeAction ? 'opt-size has-action' : 'opt-size'}>
        <fieldset data-dim="size" className={`opt-group${shake && missing.includes('size') ? ' shake' : ''}`}>
          <legend>{t('product.size')}{sel.size && <>: <strong className="opt-chosen">{sizes.find((s) => s.key === sel.size)?.value}</strong></>}</legend>
          {opts.colors.length > 0 && sel.color == null
            ? <p className="hint opt-wait">{t('product.pickColorForSizes')}</p>
            : (
              <div className="opt-row" role="radiogroup" aria-label={t('product.size')} onKeyDown={(e) => onArrows(e, rtl)}>
                {sizes.map((s, i) => {
                  const on = s.key === sel.size;
                  const tab = on || (sel.size == null && i === firstOn(sizes.map((x) => x.available)));
                  return (
                    <button key={s.key} type="button" role="radio" aria-checked={on} disabled={!s.available} tabIndex={tab ? 0 : -1}
                      aria-label={`${s.value}${s.available ? '' : ` — ${t('product.unavailable')}`}`}
                      className={`size-btn${on ? ' active' : ''}${s.available ? '' : ' off'}`} onClick={() => pick('size', s.key)}>{s.value}</button>
                  );
                })}
              </div>
            )}
        </fieldset>
        {sizeAction}
        </div>
      )}
    </div>
  );
}
