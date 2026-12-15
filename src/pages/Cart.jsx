import { usePageMeta } from '../lib/meta.js';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { imageUrl } from '../lib/supabase.js';
import { MAX_QTY, freeShippingStatus, lineKey, lineTotal } from '../lib/shop.js';
import { FreeShippingNotice, useFreeShipping } from '../components/FreeShipping.jsx';
import { StateView } from '../components/ui.jsx';
import { IconArrow, IconBag, IconMinus, IconPlus, IconTrash } from '../components/Icons.jsx';
import FitImage from '../components/FitImage.jsx';

export function CartLines({ editable = true }) {
  const { t, lang, money } = useSettings();
  const { items, update, remove } = useCart();
  return (
    <ul className="lines">
      {items.map((it) => {
        const key = lineKey(it.productId, it.variantId);
        const name = it[`name_${lang}`] || it.name_ar;
        const variant = it[`variant_${lang}`] || it.variant_ar;
        return (
          <li key={key} className={`line${it.unavailable ? ' line-off' : ''}`}>
            {it.image ? <FitImage src={imageUrl(it.image)} frame={it.frame} className="line-img" lazy /> : <div className="img-ph line-img"><IconBag width={22} height={22} /></div>}
            <div className="line-body">
              <Link to={`/products/${it.slug}`}><strong>{name}</strong></Link>
              {variant && <span className="line-variant">{variant}</span>}
              <span className="line-unit">{money(it.price)}</span>
              {it.unavailable && <p className="bad" role="alert">{t('cart.unavailableLine')}</p>}
            </div>
            <strong className="line-total">{money(lineTotal(it.price, it.qty))}</strong>
            {editable ? (
              <div className="line-actions">
                <div className="stepper" role="group" aria-label={`${t('product.qty')}: ${name}`}>
                  <button type="button" onClick={() => update(key, it.qty - 1)} disabled={it.qty <= 1} aria-label={t('cart.decrease')}><IconMinus width={18} height={18} /></button>
                  <output aria-live="polite"><span key={it.qty} className="qty-pop">{it.qty}</span></output>
                  <button type="button" onClick={() => update(key, it.qty + 1)} disabled={it.qty >= MAX_QTY} aria-label={t('cart.increase')}><IconPlus width={18} height={18} /></button>
                </div>
                <button type="button" className="btn btn-ghost btn-sm line-remove" onClick={() => remove(key)} aria-label={`${t('cart.remove')}: ${name}`}><IconTrash width={18} height={18} />{t('cart.remove')}</button>
              </div>
            ) : <span className="line-qty">× {it.qty}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default function Cart() {
  usePageMeta({ title: useSettings().t('nav.cart'), noindex: true });
  const { t, money } = useSettings();
  const { items, subtotal, refresh, priceChanged, hasUnavailable, clear, count } = useCart();
  const [confirmClear, setConfirmClear] = useState(false);
  const fsFree = freeShippingStatus(useFreeShipping(), subtotal).free;
  useEffect(() => { refresh().catch(() => {}); /* eslint-disable-next-line */ }, []);
  if (items.length === 0) {
    return (
      <StateView kind="empty" title={t('cart.emptyTitle')} actions={<Link className="btn btn-primary btn-lg" to="/products">{t('home.cta')}<IconArrow className="i-dir" width={20} height={20} /></Link>}>
        <p>{t('cart.emptyBody')}</p>
      </StateView>
    );
  }
  return (
    <>
      <div className="page-head row"><h1>{t('cart.title')} <small className="count-note">({count})</small></h1>
        {confirmClear ? (
          <span className="row confirm-inline" role="alert">{t('cart.clearConfirm')}
            <button type="button" className="btn btn-sm" onClick={() => { clear(); setConfirmClear(false); }}>{t('cart.clearYes')}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>{t('common.cancel')}</button></span>
        ) : <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>{t('cart.clear')}</button>}
      </div>
      {priceChanged && <p className="notice" role="status">{t('cart.priceChanged')}</p>}
      <div className="cart-layout">
        <CartLines />
        <div className="summary summary-sticky">
          <p className="row"><span>{t('cart.subtotal')}</span><strong className="summary-total">{money(subtotal)}</strong></p>
          <FreeShippingNotice amount={subtotal} />
          {!fsFree && <p className="muted summary-note">{t('cart.shippingNote')}</p>}
          {hasUnavailable && <p className="bad" role="alert">{t('cart.unavailableLine')}</p>}
          {hasUnavailable
            ? <button type="button" className="btn btn-primary btn-lg btn-block" disabled>{t('cart.checkout')}</button>
            : <Link className="btn btn-primary btn-lg btn-block" to="/checkout">{t('cart.checkout')}<IconArrow className="i-dir" width={20} height={20} /></Link>}
          <p className="summary-cod"><span className="avail-dot" aria-hidden="true" />{t('checkout.payment')}</p>
          <p className="summary-link"><Link to="/delivery">{t('product.deliveryReturns')}</Link></p>
        </div>
      </div>
    </>
  );
}
