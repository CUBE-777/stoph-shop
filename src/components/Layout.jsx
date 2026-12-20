import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useFavorites } from '../context/FavoritesContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { listCategories } from '../services/catalog.js';
import { Logo, StateView, useBump } from './ui.jsx';
import { IconArrowUp, IconBox, IconCart, IconClose, IconGlobe, IconGrid, IconHeart, IconHome, IconMail, IconMenu, IconMoon, IconPhone, IconSearch, IconSun, IconWhatsapp } from './Icons.jsx';
import { isConfigured } from '../lib/supabase.js';
import ErrorBoundary from './ErrorBoundary.jsx';
import { useReveal } from '../lib/motion.js';
import { useContactWhatsapp } from '../lib/contact.js';

function SearchForm({ id, onDone }) {
  const { t } = useSettings();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const urlQ = pathname === '/products' ? new URLSearchParams(search).get('q') || '' : '';
  const [q, setQ] = useState(urlQ);
  const input = useRef(null);
  useEffect(() => { setQ(urlQ); }, [urlQ]);          // the box shows the term that produced the results on screen
  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/products?q=${encodeURIComponent(term)}` : '/products');
    onDone?.();
  };
  return (
    <form className="search" role="search" onSubmit={submit}>
      <label className="sr" htmlFor={id}>{t('search.label')}</label>
      <input ref={input} id={id} type="search" enterKeyHint="search" autoComplete="off" placeholder={t('search.placeholder')} value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
      {q && <button className="search-clear" type="button" aria-label={t('search.clear')} onClick={() => { setQ(''); input.current?.focus(); }}><IconClose width={16} height={16} /></button>}
      <button className="search-btn" type="submit" aria-label={t('search.submit')}><IconSearch width={20} height={20} /></button>
    </form>
  );
}

function CountBadge({ n }) {
  const bump = useBump(n);
  return n > 0 ? <span className={`count${bump ? ' count-bump' : ''}`} aria-hidden="true">{n > 99 ? '99+' : n}</span> : null;
}

function Footer({ cats }) {
  const { t, loc } = useSettings();
  const phone = import.meta.env.VITE_CONTACT_PHONE;
  const { digits: wa } = useContactWhatsapp();
  const email = import.meta.env.VITE_CONTACT_EMAIL;
  const reveal = useReveal();
  return (
    <footer className="site-footer">
      <div {...reveal} className={`container foot-grid${reveal.className ? ` ${reveal.className}` : ''}`}>
        <div className="foot-brand">
          <Link to="/" aria-label="Stoph Shop"><Logo size="footer" /></Link>
          <p>{t('footer.cod')}</p>
        </div>
        <nav aria-label={t('footer.shop')}>
          <h2 className="foot-h">{t('footer.shop')}</h2>
          <ul>
            <li><Link to="/products">{t('nav.shopAll')}</Link></li>
            {(cats || []).slice(0, 5).map((c) => <li key={c.id}><Link to={`/products?category=${c.slug}`}>{loc(c, 'name')}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label={t('footer.help')}>
          <h2 className="foot-h">{t('footer.help')}</h2>
          <ul>
            <li><Link to="/track">{t('nav.track')}</Link></li>
            <li><Link to="/delivery">{t('nav.delivery')}</Link></li>
            <li><Link to="/contact">{t('nav.contact')}</Link></li>
          </ul>
        </nav>
        <div>
          <h2 className="foot-h">{t('footer.contactUs')}</h2>
          <ul className="foot-contact">
            {phone && <li><a href={`tel:${phone}`} dir="ltr"><IconPhone width={18} height={18} />{phone}</a></li>}
            {wa && <li><a href={`https://wa.me/${wa}`} rel="noopener noreferrer" target="_blank"><IconWhatsapp width={18} height={18} />WhatsApp</a></li>}
            {email && <li><a href={`mailto:${email}`} dir="ltr"><IconMail width={18} height={18} />{email}</a></li>}
            {!phone && !wa && !email && <li><Link to="/contact">{t('nav.contact')}</Link></li>}
          </ul>
        </div>
      </div>
      <div className="container foot-bottom">
        <p>© {new Date().getFullYear()} Stoph Shop — {t('footer.rights')}</p>
        <button type="button" className="to-top" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
          <IconArrowUp width={18} height={18} />{t('footer.top')}
        </button>
      </div>
    </footer>
  );
}

// Floating WhatsApp button, on every storefront page. Number: set in /admin → Settings (migration 17), VITE_CONTACT_WHATSAPP as fallback; same source as the footer / contact page.
// On phones it floats above the bottom navigation (CSS), above the product page's sticky buy bar (body.has-sticky-buy)
// and above the cart's pinned summary (its height is measured here, only on /cart).
function WhatsAppFab({ pathname, noBottomNav }) {
  const { t } = useSettings();
  const [lift, setLift] = useState(0);
  const { digits } = useContactWhatsapp();
  useEffect(() => {
    if (pathname !== '/cart' || typeof ResizeObserver === 'undefined') return undefined;
    const main = document.getElementById('main');
    if (!main) return undefined;
    let ro = null; let cur = null;
    const sync = () => {
      const el = main.querySelector('.summary-sticky');
      if (el === cur) return;
      ro?.disconnect(); ro = null; cur = el;
      if (!el) { setLift(0); return; }
      ro = new ResizeObserver(() => setLift(el.offsetHeight));
      ro.observe(el);
    };
    const mo = new MutationObserver(sync);          // the summary appears only after the cart has loaded
    mo.observe(main, { childList: true, subtree: true });
    sync();
    return () => { mo.disconnect(); ro?.disconnect(); setLift(0); };
  }, [pathname]);
  if (!digits) return null;
  const href = `https://wa.me/${digits}?text=${encodeURIComponent(t('wa.message'))}`;
  return (
    <a className={`wa-fab${noBottomNav ? ' wa-fab-nobn' : ''}`} href={href} target="_blank" rel="noopener noreferrer" aria-label={t('wa.label')} title={t('wa.label')} style={lift ? { '--wa-lift': `${lift}px` } : undefined}>
      <IconWhatsapp width={28} height={28} />
    </a>
  );
}

export default function Layout() {
  const { t, loc, lang, setLang, theme, setTheme } = useSettings();
  const { count } = useCart();
  const fav = useFavorites();
  const cartBump = useBump(count);
  const cats = useAsync(listCategories, []);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname, search } = useLocation();
  const mainRef = useRef(null);
  const topRef = useRef(null);
  const menuBtn = useRef(null);
  const closeBtn = useRef(null);
  const prevPath = useRef(pathname);
  const activeCat = pathname === '/products' ? new URLSearchParams(search).get('category') : null;

  // Keyboard / screen-reader users: after navigating to ANOTHER page, scroll to the top and move focus to the content.
  // (Compared with the previous path so React StrictMode's double effect run never steals focus on first load.)
  useEffect(() => {
    if (prevPath.current === pathname) return;
    prevPath.current = pathname;
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
    setOpen(false);
  }, [pathname]);
  useEffect(() => { document.body.classList.toggle('no-scroll', open); return () => document.body.classList.remove('no-scroll'); }, [open]);
  useEffect(() => { if (!open) return undefined; const k = (e) => { if (e.key === 'Escape') { setOpen(false); menuBtn.current?.focus(); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open]);
  useEffect(() => { if (open) closeBtn.current?.focus(); }, [open]);

  // The header slides away while reading down the page and returns on any upward scroll (saves ~150px on phones).
  useEffect(() => {
    let last = window.scrollY; let ticking = false;
    const on = () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY; const dy = y - last;
        setScrolled(y > 8);
        if (y < 120) setHidden(false); else if (dy > 6) setHidden(true); else if (dy < -6) setHidden(false);
        last = y; ticking = false;
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const reveal = () => setHidden(false);
  useEffect(() => { window.addEventListener('stoph:show-header', reveal); return () => window.removeEventListener('stoph:show-header', reveal); }, []);   // sent by flyToCart
  // Sticky page elements (gallery, order summary) sit just below the header while it is visible and near the top when it slides away.
  useEffect(() => {
    const el = topRef.current; if (!el) return undefined;
    const apply = () => document.documentElement.style.setProperty('--sticky-top', `${(hidden && !open ? 0 : el.offsetHeight) + 16}px`);
    apply();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null; ro?.observe(el);
    window.addEventListener('resize', apply);
    return () => { ro?.disconnect(); window.removeEventListener('resize', apply); };
  }, [hidden, open]);

  const close = () => setOpen(false);
  const hideBottom = pathname === '/cart' || pathname === '/checkout';
  const langBtn = (cls) => <button type="button" className={`icon-btn ${cls}`} onClick={() => setLang(lang === 'ar' ? 'fr' : 'ar')} lang={lang === 'ar' ? 'fr' : 'ar'} aria-label={t('nav.langFull')}><IconGlobe /><span className="icon-txt">{t('nav.lang')}</span></button>;
  const themeBtn = (cls) => <button type="button" className={`icon-btn ${cls}`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={t('nav.theme')}>{theme === 'dark' ? <IconSun /> : <IconMoon />}</button>;
  const catList = cats.data || [];

  return (
    <>
      <a className="skip" href="#main">{t('a11y.skip')}</a>
      <div ref={topRef} className={`top${hidden && !open ? ' top-hidden' : ''}${scrolled ? ' top-scrolled' : ''}`} onFocus={reveal}>
        <div className="announce" role="region" aria-label={t('announce.label')}>
          <div className="container announce-in">
            <p className="announce-msg"><IconBox width={16} height={16} /><span>{t('home.cod')} <i aria-hidden="true" className="dot-sep" /> {t('home.nation')}</span></p>
            <nav className="announce-links" aria-label={t('nav.utility')}>
              <Link to="/track">{t('nav.track')}</Link>
              <Link to="/delivery">{t('nav.delivery')}</Link>
              <Link to="/contact">{t('nav.contact')}</Link>
              {langBtn('ann-btn')}{themeBtn('ann-btn')}
            </nav>
          </div>
        </div>
        <header className="site-header store-header">
          <div className="container hbar">
            <button ref={menuBtn} type="button" className="icon-btn menu-btn" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)} aria-label={t('nav.menu')}><IconMenu /></button>
            <Link to="/" className="brand" onClick={close} aria-label="Stoph Shop"><Logo /></Link>
            <div className="hsearch"><SearchForm id="search-d" /></div>
            <div className="tools">
              <Link to="/favorites" className="icon-btn" aria-label={`${t('nav.favorites')} (${fav.count})`}><IconHeart filled={fav.count > 0} /><CountBadge n={fav.count} /></Link>
              <Link to="/cart" data-cart-target className={`icon-btn${cartBump ? ' cart-bump' : ''}`} aria-label={`${t('nav.cart')} (${count})`}><IconCart /><CountBadge n={count} /></Link>
            </div>
          </div>
          <nav className="container catnav" aria-label={t('nav.main')}>
            <NavLink to="/" end>{t('nav.home')}</NavLink>
            <NavLink to="/products" end className={({ isActive }) => (isActive && !activeCat ? 'active' : '')}>{t('nav.shopAll')}</NavLink>
            {catList.map((c) => <Link key={c.id} to={`/products?category=${c.slug}`} className={activeCat === c.slug ? 'active' : undefined} aria-current={activeCat === c.slug ? 'page' : undefined}>{loc(c, 'name')}</Link>)}
          </nav>
          <div className="container hsearch-m"><SearchForm id="search-m" /></div>
        </header>
      </div>

      {open && <button type="button" className="scrim" aria-label={t('nav.close')} onClick={() => { close(); menuBtn.current?.focus(); }} tabIndex={-1} />}
      <nav id="nav" className={`drawer${open ? ' open' : ''}`} aria-label={t('nav.main')} aria-hidden={!open} {...(!open ? { inert: '' } : {})}>
        <div className="drawer-head">
          <Logo />
          <button ref={closeBtn} type="button" className="icon-btn" onClick={() => { close(); menuBtn.current?.focus(); }} aria-label={t('nav.close')}><IconClose /></button>
        </div>
        <div className="drawer-body">
          <ul className="drawer-list">
            <li><NavLink to="/" end onClick={close}>{t('nav.home')}</NavLink></li>
            <li><NavLink to="/products" end className={({ isActive }) => (isActive && !activeCat ? 'active' : '')} onClick={close}>{t('nav.shopAll')}</NavLink></li>
          </ul>
          {catList.length > 0 && (
            <>
              <h2 className="drawer-h">{t('nav.categories')}</h2>
              <ul className="drawer-list">
                {catList.map((c) => <li key={c.id}><Link to={`/products?category=${c.slug}`} className={activeCat === c.slug ? 'active' : undefined} onClick={close}>{loc(c, 'name')}</Link></li>)}
              </ul>
            </>
          )}
          <ul className="drawer-list drawer-sub">
            <li><NavLink to="/track" onClick={close}>{t('nav.track')}</NavLink></li>
            <li><NavLink to="/delivery" onClick={close}>{t('nav.delivery')}</NavLink></li>
            <li><NavLink to="/contact" onClick={close}>{t('nav.contact')}</NavLink></li>
          </ul>
        </div>
        <div className="drawer-foot">{langBtn('drawer-btn')}{themeBtn('drawer-btn')}</div>
      </nav>

      <main id="main" ref={mainRef} tabIndex={-1} className="container main">
        {!isConfigured ? (
          <StateView kind="error" title={t('setup.title')}><p>{t('setup.body')}</p></StateView>
        ) : <ErrorBoundary resetKey={pathname + search}><div key={pathname} className="page-enter"><Outlet /></div></ErrorBoundary>}
      </main>
      <Footer cats={cats.data} />
      <WhatsAppFab pathname={pathname} noBottomNav={hideBottom} />
      {!hideBottom && (
        <nav className="bottom-nav" aria-label={t('nav.quick')}>
          <NavLink to="/" end><IconHome /><span>{t('nav.home')}</span></NavLink>
          <NavLink to="/products"><IconGrid /><span>{t('nav.products')}</span></NavLink>
          <NavLink to="/favorites"><span className="bn-ico"><IconHeart filled={fav.count > 0} /><CountBadge n={fav.count} /></span><span>{t('nav.favorites')}</span></NavLink>
          <NavLink to="/track"><IconBox /><span>{t('nav.trackShort')}</span></NavLink>
          <NavLink to="/cart" data-cart-target><span className="bn-ico"><IconCart /><CountBadge n={count} /></span><span>{t('nav.cart')}</span></NavLink>
        </nav>
      )}
    </>
  );
}
