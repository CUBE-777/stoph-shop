import { useAsync } from '../lib/hooks.js';
import { getFreeShipping } from '../services/catalog.js';
import { freeShippingStatus, normalizeFreeShipping } from '../lib/shop.js';
import { useSettings } from '../context/SettingsContext.jsx';
import { IconTruck } from './Icons.jsx';

// The shared, cached free-delivery configuration (see getFreeShipping). Until it loads, or if it fails, the UI shows nothing.
export function useFreeShipping() {
  const s = useAsync(getFreeShipping, []);
  return s.data || normalizeFreeShipping(null);
}

export const FreeBadge = () => {
  const { t } = useSettings();
  return <span className="fs-badge"><IconTruck width={14} height={14} aria-hidden="true" />{t('ship.freeBadge')}</span>;
};

// Cart / checkout: live message that follows the amount the customer pays for the goods.
export function FreeShippingNotice({ amount }) {
  const { t, money } = useSettings();
  const st = freeShippingStatus(useFreeShipping(), amount);
  if (st.mode === 'off') return null;
  if (st.free) {
    return <p className="fs-note fs-ok" role="status"><FreeBadge /><span>{t(st.mode === 'all' ? 'ship.allText' : 'ship.reached')}</span></p>;
  }
  const pct = Math.round(st.progress * 100);
  return (
    <div className="fs-note" role="status" aria-live="polite">
      <p><IconTruck width={18} height={18} aria-hidden="true" /><span>{t('ship.addMore').replace('{amount}', money(st.remaining))}</span></p>
      <div className="fs-bar" role="progressbar" aria-label={t('ship.progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ inlineSize: `${pct}%` }} /></div>
    </div>
  );
}

// Product page: static information (a single product is not a cart, so no "remaining" amount here).
export function FreeShippingInfo() {
  const { t, money } = useSettings();
  const st = freeShippingStatus(useFreeShipping(), 0);
  if (st.mode === 'off') return null;
  return (
    <p className="fs-note fs-info">
      <FreeBadge />
      <span>{st.mode === 'all' ? t('ship.allText') : t('ship.fromAmount').replace('{amount}', money(st.min))}</span>
    </p>
  );
}
