import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { getShippingRates, placeOrder, quoteOrder } from '../services/catalog.js';
import { errorKey } from '../lib/supabase.js';
import { FreeBadge, FreeShippingNotice, useFreeShipping } from '../components/FreeShipping.jsx';
import { checkoutSignature, freeShippingStatus, clearCheckoutToken, getCheckoutToken, normalizeCoupon, normalizePhone, pickShippingFee, toLatinDigits, validateCheckout } from '../lib/shop.js';
import { Field, StateView } from '../components/ui.jsx';
import { IconBox, IconCheck, IconLock, IconPhone, IconTruck } from '../components/Icons.jsx';
import { CartLines } from './Cart.jsx';
import { usePageMeta } from '../lib/meta.js';
import { scrollBehavior } from '../lib/motion.js';

export default function Checkout() {
  const { t, money } = useSettings();
  usePageMeta({ title: t('checkout.title'), noindex: true });
  const { items, subtotal, clear, refresh, hasUnavailable } = useCart();
  const navigate = useNavigate();
  const rates = useAsync(getShippingRates, []);
  const fsCfg = useFreeShipping();
  const [form, setForm] = useState({ full_name: '', phone: '', city: '', address: '', notes: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);                          // synchronous guard: a double tap can fire twice before React re-renders
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState('');            // applied coupon code
  const [couponMsg, setCouponMsg] = useState(null);
  const [quote, setQuote] = useState(null);            // server-computed totals
  const [quoting, setQuoting] = useState(false);
  useEffect(() => { refresh().catch(() => {}); /* eslint-disable-next-line */ }, []);

  // Totals come from the server (it knows coupons, sale windows and shipping rates). Debounced.
  const itemsKey = JSON.stringify(items.map((i) => [i.productId, i.variantId, i.qty]));
  useEffect(() => {
    if (items.length === 0) return undefined;
    let alive = true;
    setQuoting(true);
    const timer = setTimeout(async () => {
      try {
        const q = await quoteOrder(items, form.city.trim(), coupon, toLatinDigits(form.phone));
        if (!alive) return;
        if (q?.error) { setCouponMsg({ bad: true, key: `err.${q.error}` }); setCoupon(''); setQuote(null); }
        else { setQuote(q); if (coupon) setCouponMsg({ bad: false, key: 'checkout.couponApplied' }); }
      } catch (err) {
        if (!alive) return;
        setQuote(null);
        if (coupon) { setCouponMsg({ bad: true, key: errorKey(err) }); setCoupon(''); }
      } finally { if (alive) setQuoting(false); }
    }, 400);
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, form.city, form.phone, coupon]);

  if (items.length === 0) return <StateView kind="empty" title={t('checkout.emptyTitle')} actions={<Link className="btn btn-primary" to="/products">{t('home.cta')}</Link>}><p>{t('checkout.empty')}</p></StateView>;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const goods = quote ? Number(quote.subtotal) - Number(quote.coupon_discount || 0) : subtotal;   // what is paid for the goods (server numbers once quoted)
  const baseFee = rates.data ? pickShippingFee(rates.data, form.city) : null;
  const fee = freeShippingStatus(fsCfg, goods).free ? 0 : baseFee;   // preview only until the server quote arrives
  const cities = (rates.data || []).filter((r) => !r.is_default).map((r) => r.city);

  const submit = async (e) => {
    e.preventDefault();
    if (busy || lock.current) return;
    const clean = { ...form, phone: toLatinDigits(form.phone) };
    const errs = validateCheckout(clean);
    setErrors(errs);
    setSubmitError(null);
    if (Object.keys(errs).length) {
      const first = ['full_name', 'phone', 'city', 'address', 'notes'].find((k) => errs[k]);
      requestAnimationFrame(() => { const el = document.getElementById(first); el?.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() }); el?.focus?.({ preventScroll: true }); });
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      const data = { ...clean, phone: normalizePhone(clean.phone) };
      // Same cart + same details => same token, so a retry after a timeout returns the existing order (server-side, migration 12).
      const token = getCheckoutToken(window.sessionStorage, checkoutSignature(items, data), () => crypto.randomUUID());
      const res = await placeOrder(data, items, coupon, token);
      clearCheckoutToken(window.sessionStorage);
      clear();
      navigate('/order-success', { replace: true, state: { orderNumber: res.order_number, total: res.total, trackingCode: res.tracking_code } });
    } catch (err) {
      const key = errorKey(err);
      setSubmitError(key);
      if (/unavailable|invalid_variant|variant_required/.test(key)) refresh().catch(() => {});
      if (/coupon/.test(key)) setCoupon('');
    } finally { setBusy(false); lock.current = false; }
  };

  return (
    <>
      <ol className="steps" aria-label={t('checkout.stepsLabel')}>
        <li className="done"><Link to="/cart"><span className="step-dot"><IconCheck width={14} height={14} /></span>{t('cart.title')}</Link></li>
        <li aria-current="step"><span className="step-dot">2</span>{t('checkout.title')}</li>
        <li><span className="step-dot">3</span>{t('success.title')}</li>
      </ol>
      <div className="page-head"><h1>{t('checkout.title')}</h1></div>
      <div className="checkout">
        <form className="checkout-form" onSubmit={submit} noValidate aria-describedby={submitError ? 'submit-err' : undefined}>
          <h2 className="form-h">{t('checkout.yourDetails')}</h2>
          <Field label={t('checkout.name')} htmlFor="full_name" error={errors.full_name && t(`err.${errors.full_name}`)}>
            <input id="full_name" autoComplete="name" enterKeyHint="next" value={form.full_name} onChange={set('full_name')} maxLength={100} aria-invalid={!!errors.full_name} aria-describedby={errors.full_name ? 'full_name-err' : undefined} required />
          </Field>
          <Field label={t('checkout.phone')} htmlFor="phone" hint={t('checkout.phoneHint')} error={errors.phone && t(`err.${errors.phone}`)}>
            <input id="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" value={form.phone} onChange={set('phone')} maxLength={20} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'phone-err' : undefined} required />
          </Field>
          <Field label={t('checkout.city')} htmlFor="city" error={errors.city && t(`err.${errors.city}`)}>
            <input id="city" list="cities" autoComplete="address-level2" value={form.city} onChange={set('city')} maxLength={60} aria-invalid={!!errors.city} aria-describedby={errors.city ? 'city-err' : undefined} required />
            <datalist id="cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label={t('checkout.address')} htmlFor="address" error={errors.address && t(`err.${errors.address}`)}>
            <textarea id="address" rows="3" autoComplete="street-address" value={form.address} onChange={set('address')} maxLength={300} aria-invalid={!!errors.address} aria-describedby={errors.address ? 'address-err' : undefined} required />
          </Field>
          <Field label={t('checkout.notes')} htmlFor="notes" error={errors.notes && t(`err.${errors.notes}`)}>
            <textarea id="notes" rows="2" value={form.notes} onChange={set('notes')} maxLength={500} />
          </Field>
          {Object.keys(errors).length > 0 && <p className="bad" role="alert">{t('checkout.fix')}</p>}
          {submitError && <p className="bad" id="submit-err" role="alert">{t(submitError)}</p>}
          <p className="row form-total"><span>{t('checkout.total')}</span><strong>{quoting ? '…' : quote ? money(quote.total) : money(fee == null ? subtotal : subtotal + fee)}</strong></p>
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy || hasUnavailable}>
            {busy ? <><span className="spinner spinner-sm" aria-hidden="true" />{t('checkout.submitting')}</> : <><IconLock width={18} height={18} />{t('checkout.submit')}</>}
          </button>
          <p className="form-cod"><span className="avail-dot" aria-hidden="true" />{t('checkout.payment')}</p>
          <section className="next-steps" aria-labelledby="h-next">
            <h2 id="h-next">{t('checkout.whatNext')}</h2>
            <ol>
              <li><span className="perk-ico"><IconPhone width={18} height={18} /></span>{t('checkout.next1')}</li>
              <li><span className="perk-ico"><IconTruck width={18} height={18} /></span>{t('checkout.next2')}</li>
              <li><span className="perk-ico"><IconBox width={18} height={18} /></span>{t('checkout.next3')}</li>
            </ol>
            <Link className="more-link" to="/delivery">{t('info.seeAll')}</Link>
          </section>
          {hasUnavailable && <p className="bad" role="alert">{t('cart.unavailableLine')} <Link to="/cart">{t('nav.cart')}</Link></p>}
        </form>

        <aside className="summary" aria-label={t('checkout.summary')}>
          <h2>{t('checkout.summary')}</h2>
          <CartLines editable={false} />
          <div className="coupon">
            <label htmlFor="coupon" className="sr">{t('checkout.coupon')}</label>
            <input id="coupon" dir="ltr" placeholder={t('checkout.coupon')} value={couponInput} maxLength={32} autoComplete="off"
              onChange={(e) => setCouponInput(e.target.value)} />
            <button type="button" className="btn" disabled={!couponInput.trim()}
              onClick={() => { setCouponMsg(null); setCoupon(normalizeCoupon(couponInput)); }}>{t('checkout.apply')}</button>
          </div>
          {couponMsg && <p className={couponMsg.bad ? 'bad' : 'ok'} role="status">{t(couponMsg.key)}</p>}
          <p className="row"><span>{t('cart.subtotal')}</span><strong>{money(quote ? quote.subtotal : subtotal)}</strong></p>
          {quote?.coupon_discount > 0 && <p className="row ok"><span>{t('checkout.couponDiscount')} ({quote.coupon_code})</span><strong>−{money(quote.coupon_discount)}</strong></p>}
          <p className="row"><span>{t('checkout.shipping')}</span>
            <strong>{(quote ? quote.free_shipping : fee === 0) ? <span className="fs-line">{quote?.shipping_base > 0 && <s className="fs-old">{money(quote.shipping_base)}</s>}<FreeBadge />{money(0)}</span> : quote ? money(quote.shipping_fee) : fee == null ? t('checkout.shippingTbd') : money(fee)}</strong></p>
          <FreeShippingNotice amount={goods} />
          <p className="row total"><span>{t('checkout.total')}</span><strong>{quoting ? '…' : quote ? money(quote.total) : money(fee == null ? subtotal : subtotal + fee)}</strong></p>
        </aside>
      </div>
    </>
  );
}
