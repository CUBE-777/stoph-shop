import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFavorites } from '../context/FavoritesContext.jsx';
import { IconAlert, IconBag, IconHeart, IconRefresh, IconSearchOff } from './Icons.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { errorKey, imageUrl } from '../lib/supabase.js';
import { discountPercent, isOnSale, productAvailability, unitPrice } from '../lib/shop.js';

// ---- Brand ---------------------------------------------------------------------------------------------------------
// "S." mark (blue squircle, white S, saffron dot) + monoline "stoph" wordmark. Both are inline SVG: no image download,
// the wordmark follows the text colour (works on light, dark and the always-dark footer). VITE_LOGO_URL still overrides.
export function LogoMark({ size = 40, inverse = false, className = '' }) {
  return (
    <svg className={`logo-mark ${className}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="14" fill={inverse ? '#FFFFFF' : 'var(--brand-blue)'} />
      <path d="M32.5 16.2C30 12.6 25 11.6 21.6 13.1 17.2 15.1 17.4 20.8 22.2 22.8L26.6 24.6C31.6 26.7 31.8 32.6 27.4 34.6 23.6 36.3 18.4 35.2 15.4 31.6" fill="none" stroke={inverse ? 'var(--brand-blue)' : '#FFFFFF'} strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="35.5" cy="34.5" r="3.4" fill="var(--brand-saffron)" />
    </svg>
  );
}

export function Wordmark({ className = '' }) {
  return (
    <svg className={`wordmark-svg ${className}`} viewBox="0 0 104 37" fill="none" stroke="currentColor" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M14 16.6C12.6 14.8 8.2 14.2 6.4 16.2 4.6 18.4 6.6 20.4 9.2 21.4L11 22.1C14 23.3 14.6 26 12.6 28 10.6 30 6.4 29.6 4 27.4" />
      <path d="M26.5 7.5V25.6C26.5 28.4 28.2 30 31.2 30M21 17H31" />
      <circle cx="45.5" cy="22" r="8" /><path d="M60 14V34" /><circle cx="68.5" cy="22" r="8" />
      <path d="M84 4V30M84 22C84 17.5 87 14 91.5 14 96 14 98.5 17 98.5 21.5V30" />
    </svg>
  );
}

export function Logo({ size = 'header' }) {
  const custom = import.meta.env.VITE_LOGO_URL;
  if (custom) return <img className="logo-img" src={custom} alt="Stoph Shop" height="32" />;
  return (
    <span className={`logo logo-${size}`} role="img" aria-label="Stoph Shop">
      <LogoMark size={size === 'footer' ? 44 : 38} />
      <Wordmark />
    </span>
  );
}

// ---- Loading / empty / error ---------------------------------------------------------------------------------------
export function Spinner({ label }) {
  const { t } = useSettings();
  return <div className="spinner-wrap" role="status"><span className="spinner" aria-hidden="true" /><span className="sr">{label || t('state.loadingLabel')}</span></div>;
}

export function SkeletonCard() {
  return <div className="sk-card" aria-hidden="true"><div className="sk sk-media" /><div className="sk sk-line" /><div className="sk sk-line sk-short" /></div>;
}

export function SkeletonGrid({ n = 8 }) {
  const { t } = useSettings();
  return (
    <div role="status" aria-busy="true">
      <span className="sr">{t('state.loadingLabel')}</span>
      <div className="grid" aria-hidden="true">{Array.from({ length: n }, (_, k) => <SkeletonCard key={k} />)}</div>
    </div>
  );
}

export function SkeletonDetail() {
  const { t } = useSettings();
  return (
    <div className="detail" role="status" aria-busy="true">
      <span className="sr">{t('state.loadingLabel')}</span>
      <div className="sk sk-gallery" aria-hidden="true" />
      <div className="info" aria-hidden="true"><div className="sk sk-line sk-short" /><div className="sk sk-title" /><div className="sk sk-line sk-short" /><div className="sk sk-block" /><div className="sk sk-btn" /></div>
    </div>
  );
}

const STATE_ICONS = { empty: IconBag, search: IconSearchOff, error: IconAlert };
export function StateView({ kind = 'empty', title, children, actions, role }) {
  const Icon = STATE_ICONS[kind] || IconBag;
  return (
    <section className={`state state-${kind}`} role={role || (kind === 'error' ? 'alert' : undefined)}>
      <span className="state-ico" aria-hidden="true"><Icon width={30} height={30} /></span>
      {title && <h1 className="state-title">{title}</h1>}
      {children && <div className="state-body">{children}</div>}
      {actions && <div className="state-actions">{actions}</div>}
    </section>
  );
}

// Loading / error / empty wrapper for async data. `skeleton`: 'grid' | 'detail' | undefined (spinner).
export function Async({ state, children, empty, isEmpty, skeleton, emptyTitle, emptyKind = 'empty', emptyActions }) {
  const { t } = useSettings();
  if (state.loading && !state.data) {
    if (skeleton === 'grid') return <SkeletonGrid />;
    if (skeleton === 'detail') return <SkeletonDetail />;
    return <Spinner />;
  }
  if (state.error) {
    return (
      <StateView kind="error" title={t('state.errorTitle')} actions={<button className="btn btn-primary" onClick={state.reload}><IconRefresh width={18} height={18} />{t('common.retry')}</button>}>
        <p>{t(errorKey(state.error))}</p>
      </StateView>
    );
  }
  if (isEmpty && isEmpty(state.data)) return <StateView kind={emptyKind} title={emptyTitle} actions={emptyActions}>{empty}</StateView>;
  return children(state.data);
}

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <small className="hint">{hint}</small>}
      {error && <small className="error" id={`${htmlFor}-err`}>{error}</small>}
    </div>
  );
}

// ---- Product ------------------------------------------------------------------------------------------------------
export function ProductImage({ product, size = 'card' }) {
  const { t, loc } = useSettings();
  const [broken, setBroken] = useState(false);
  const img = product.product_images?.[0];
  if (!img || broken) return <div className={`img-ph img-${size}`}><IconBag width={28} height={28} /><span>{t('product.noImage')}</span></div>;
  return <img className={`img-${size}`} src={imageUrl(img.path)} alt={img.alt || loc(product, 'name')} loading="lazy" decoding="async" width="400" height="400" onError={() => setBroken(true)} />;
}

export function Price({ product, large = false }) {
  const { money, t } = useSettings();
  const sale = isOnSale(product);
  return (
    <p className={`price${large ? ' price-lg' : ''}`}>
      <span className="price-now">{money(unitPrice(product))}</span>
      {sale && <>
        <s className="price-old">{money(product.price)}</s>
        <span className="badge badge-sale">{t('product.sale')} −{discountPercent(product)}%</span>
      </>}
    </p>
  );
}

export function FavoriteButton({ product, className = '' }) {
  const { t, loc } = useSettings();
  const fav = useFavorites();
  const on = fav.has(product.id);
  return (
    <button type="button" className={`fav-btn ${className}${on ? ' on' : ''}`} aria-pressed={on}
      aria-label={`${on ? t('fav.remove') : t('fav.add')}: ${loc(product, 'name')}`} onClick={() => fav.toggle(product.id)}>
      <IconHeart filled={on} width={20} height={20} />
    </button>
  );
}

export function ProductCard({ product }) {
  const { loc, t } = useSettings();
  const { available } = productAvailability(product);
  const second = product.product_images?.[1];
  const [secondBroken, setSecondBroken] = useState(false);
  return (
    <article className={`card${available ? '' : ' card-off'}`}>
      <div className="card-media">
        <Link to={`/products/${product.slug}`} className="card-link" tabIndex={-1} aria-hidden="true">
          <ProductImage product={product} />
          {second && !secondBroken && <img className="img-card img-alt" src={imageUrl(second.path)} alt="" loading="lazy" decoding="async" width="400" height="400" onError={() => setSecondBroken(true)} />}
        </Link>
        {!available && <span className="badge badge-off">{t('product.unavailable')}</span>}
        {available && isOnSale(product) && <span className="badge badge-corner">−{discountPercent(product)}%</span>}
        <FavoriteButton product={product} />
      </div>
      <Link to={`/products/${product.slug}`} className="card-link card-body"><h3 className="card-title">{loc(product, 'name')}</h3></Link>
      <Price product={product} />
    </article>
  );
}

// Small hook shared by header badges: true for ~600 ms after the value goes UP (cart / favourites feedback).
export function useBump(value) {
  const prev = useRef(value);
  const [bump, setBump] = useState(false);
  useEffect(() => {
    if (value > prev.current) { setBump(true); const id = setTimeout(() => setBump(false), 650); prev.current = value; return () => clearTimeout(id); }
    prev.current = value; return undefined;
  }, [value]);
  return bump;
}
