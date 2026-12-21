import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FreeShippingInfo } from '../components/FreeShipping.jsx';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { getProductBySlug, listRelated } from '../services/catalog.js';
import { Async, FavoriteButton, Price, ProductCard } from '../components/ui.jsx';
import VariantPicker from '../components/VariantPicker.jsx';
import FitImage from '../components/FitImage.jsx';
import SizeGuide, { SizeGuideButton } from '../components/SizeGuide.jsx';
import { visibleGuide } from '../lib/sizeGuide.js';
import { IconBag, IconBox, IconCheck, IconChevron, IconClose, IconMinus, IconPhone, IconPlus, IconTruck, IconZoom } from '../components/Icons.jsx';
import { imageUrl } from '../lib/supabase.js';
import { normFrame } from '../lib/framing.js';
import { usePageMeta } from '../lib/meta.js';
import { flyToCart, scrollBehavior, useReveal } from '../lib/motion.js';
import { MAX_QTY, productAvailability, slideIndex, swipeDirection, unitPrice } from '../lib/shop.js';
import { buildOptions, colorParam, imagesForColor, initialSelection, missingChoices, resolveVariant, selectOption, visibleSizes, optKey } from '../lib/variants.js';

export default function ProductDetail() {
  const { slug } = useParams();
  const { t } = useSettings();
  const state = useAsync(() => getProductBySlug(slug), [slug]);
  return (
    <Async state={state} skeleton="detail" emptyKind="search" emptyTitle={t('product.notFoundTitle')} empty={<p>{t('product.notFound')}</p>}
      emptyActions={<Link className="btn btn-primary" to="/products">{t('nav.shopAll')}</Link>} isEmpty={(d) => !d}>
      {(p) => <Detail key={p.id} product={p} />}
    </Async>
  );
}

// ---- Gallery: large stage (swipe, arrows, keyboard), thumbnails, full-screen viewer --------------------------------------
function Lightbox({ images, index, name, onIndex, onClose }) {
  const { t, lang } = useSettings();
  const rtl = lang === 'ar';
  const n = images.length;
  const closeRef = useRef(null);
  const go = useCallback((d) => onIndex(slideIndex(index, n, d)), [index, n, onIndex]);
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    document.body.classList.add('no-scroll');
    return () => { document.body.classList.remove('no-scroll'); opener?.focus?.(); };
  }, []);
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(rtl ? -1 : 1);
      else if (e.key === 'ArrowLeft') go(rtl ? 1 : -1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [go, onClose, rtl]);
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={name}>
      <button type="button" className="lb-backdrop" tabIndex={-1} aria-label={t('gallery.close')} onClick={onClose} />
      <button ref={closeRef} type="button" className="lb-close" onClick={onClose} aria-label={t('gallery.close')}><IconClose /></button>
      <img key={index} className="lb-img" src={imageUrl(images[index].path)} alt={images[index].alt || name} />
      {n > 1 && (
        <>
          <button type="button" className="lb-nav lb-prev" onClick={() => go(-1)} aria-label={t('gallery.prev')}><IconChevron className="flip" /></button>
          <button type="button" className="lb-nav lb-next" onClick={() => go(1)} aria-label={t('gallery.next')}><IconChevron /></button>
          <p className="lb-count" aria-live="polite" dir="ltr">{index + 1} / {n}</p>
        </>
      )}
    </div>
  );
}

function Gallery({ images, name }) {
  const { t, lang } = useSettings();
  const rtl = lang === 'ar';
  const n = images.length;
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [broken, setBroken] = useState(false);
  const start = useRef(null);
  const dragged = useRef(false);
  const go = (d) => { setBroken(false); setI((c) => slideIndex(c, n, d)); };
  const pick = (k) => { setBroken(false); setI(k); };
  if (n === 0) return <div className="gallery"><div className="img-ph img-main"><IconBag width={40} height={40} /><span>{t('product.noImage')}</span></div></div>;
  const onPointerDown = (e) => { start.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e) => {
    const s = start.current; start.current = null;
    if (!s) return;
    dragged.current = Math.abs(e.clientX - s.x) > 10;
    const d = swipeDirection(e.clientX - s.x, e.clientY - s.y, rtl);
    if (d) go(d);
  };
  const onKeyDown = (e) => {
    if (n < 2) return;
    if (e.key === 'ArrowRight') { go(rtl ? -1 : 1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { go(rtl ? 1 : -1); e.preventDefault(); }
  };
  return (
    <div className="gallery" role="group" aria-roledescription="carousel" aria-label={t('gallery.label')} onKeyDown={onKeyDown}>
      <div className="g-stage">
        <button type="button" className="g-open" onPointerDown={onPointerDown} onPointerUp={onPointerUp} aria-label={t('gallery.zoom')}
          onClick={() => { if (dragged.current) { dragged.current = false; return; } setZoom(true); }}>
          {broken
            ? <span className="img-ph img-main"><IconBag width={40} height={40} /></span>
            : <FitImage key={images[i].path} className="img-main g-img" frame={images[i]} src={imageUrl(images[i].path)} alt={images[i].alt || name} priority={i === 0} draggable={false} onError={() => setBroken(true)} />}
          <span className="g-zoom" aria-hidden="true"><IconZoom width={20} height={20} /></span>
        </button>
        {n > 1 && (
          <>
            <button type="button" className="g-nav g-prev" onClick={() => go(-1)} aria-label={t('gallery.prev')}><IconChevron className="flip" /></button>
            <button type="button" className="g-nav g-next" onClick={() => go(1)} aria-label={t('gallery.next')}><IconChevron /></button>
            <p className="g-count" dir="ltr" aria-live="polite">{i + 1} / {n}</p>
          </>
        )}
      </div>
      {n > 1 && (
        <ul className="thumbs">
          {images.map((im, k) => (
            <li key={im.path}><button type="button" className={k === i ? 'active' : ''} onClick={() => pick(k)} aria-label={`${t('gallery.show')} ${k + 1}`} aria-current={k === i ? 'true' : undefined}>
              <FitImage src={imageUrl(im.path)} frame={im} lazy /></button></li>
          ))}
        </ul>
      )}
      {zoom && <Lightbox images={images} index={i} name={name} onIndex={pick} onClose={() => setZoom(false)} />}
    </div>
  );
}

function Detail({ product: p }) {
  const { t, loc, money } = useSettings();
  const { add } = useCart();
  const { hasVariants, available } = productAvailability(p);
  const opts = useMemo(() => buildOptions(p.product_variants), [p.product_variants]);   // colour × size model, or null = classic list
  const [variantId, setVariantId] = useState(null);
  const guide = useMemo(() => visibleGuide(p.size_guide), [p.size_guide]);
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  const [params, setParams] = useSearchParams();
  const [sel, setSel] = useState(() => initialSelection(opts, p.product_variants, { color: params.get('color'), size: params.get('size') }));
  const [tried, setTried] = useState(false);      // shopper pressed "add" without a complete choice
  const [shake, setShake] = useState(false);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [flash, setFlash] = useState(false);
  useEffect(() => { setVariantId(null); setSel(initialSelection(opts, p.product_variants, { color: params.get('color'), size: params.get('size') })); setTried(false); setAdded(false); setFlash(false); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // the chosen colour / size live in the URL (?color=14213d&size=m): the page can be shared or reloaded as it is
  useEffect(() => {
    if (!opts) return;
    const next = new URLSearchParams(params);
    if (sel.color) next.set('color', colorParam(sel.color)); else next.delete('color');
    if (sel.size) next.set('size', sel.size); else next.delete('size');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!shake) return undefined; const id = setTimeout(() => setShake(false), 600); return () => clearTimeout(id); }, [shake]);
  useEffect(() => { if (!flash) return undefined; const id = setTimeout(() => setFlash(false), 1800); return () => clearTimeout(id); }, [flash]);

  const variant = opts ? resolveVariant(p.product_variants, opts, sel) : p.product_variants.find((v) => v.id === variantId);
  const missing = missingChoices(opts, sel);
  const needVariant = hasVariants && !variant;
  const canAdd = available && (!hasVariants || (variant && variant.is_available));
  const comboOff = !!opts && missing.length === 0 && !canAdd && available;   // complete choice that does not exist / is sold out
  const allImages = p.product_images;
  const images = useMemo(() => imagesForColor(allImages, opts ? sel.color : null), [allImages, opts, sel.color]);   // the chosen colour's photos
  useEffect(() => {   // warm the cache with the first photo of every colour so switching colour is instant
    if (!opts) return undefined;
    const t = setTimeout(() => opts.colors.slice(0, 8).forEach((c) => { const f = imagesForColor(allImages, c.key)[0]; if (f) new Image().src = imageUrl(f.path); }), 600);
    return () => clearTimeout(t);
  }, [opts, allImages]);
  const saving = Math.max(0, Number(p.price) - unitPrice(p));
  usePageMeta({
    title: loc(p, 'name'), description: loc(p, 'description') || loc(p, 'name'), path: `/products/${p.slug}`,
    image: allImages[0] ? imageUrl(allImages[0].path) : null,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'Product', name: loc(p, 'name'), description: loc(p, 'description') || undefined,
      image: allImages.map((im) => imageUrl(im.path)), sku: p.slug,
      offers: { '@type': 'Offer', priceCurrency: 'MAD', price: String(unitPrice(p)), url: `${window.location.origin}/products/${p.slug}`,
        availability: available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
    },
  });

  const guideButton = guide && <SizeGuideButton onClick={() => setGuideOpen(true)} />;
  // lets the guide apply a size the shopper explicitly picks (never automatically)
  const chooser = opts?.sizes.length ? {
    has: (name) => visibleSizes(p.product_variants, opts, sel).some((s) => s.key === optKey(name) && s.available),
    apply: (name) => { setSel(selectOption(p.product_variants, opts, sel, 'size', optKey(name))); setAdded(false); },
  } : null;

  const onAdd = () => {
    if (!available) return;
    if (!canAdd) {   // incomplete or unavailable choice: say what is missing, shake that group and put the focus on it
      setTried(true); setShake(true);
      requestAnimationFrame(() => {
        const el = document.querySelector(`.options [data-dim="${missing[0] || 'size'}"] [role="radio"]:not(:disabled), .variants .variant:not(:disabled)`);
        el?.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() }); el?.focus?.({ preventScroll: true });
      });
      return;
    }
    // the thumbnail leaves from the photo when it is on screen, else from the buy button / sticky bar the shopper just pressed
    const onScreen = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight; };
    flyToCart([document.querySelector('.gallery .g-img, .gallery .img-ph'), document.querySelector('.buy-btn'), document.querySelector('.sticky-buy .btn')].find(onScreen), images[0] ? imageUrl(images[0].path) : null);
    add({
      productId: p.id, variantId: variant?.id || null, qty, price: unitPrice(p), slug: p.slug,
      name_ar: p.name_ar, name_fr: p.name_fr,
      variant_ar: variant?.label_ar || null, variant_fr: variant?.label_fr || null,
      image: images[0]?.path || null, frame: images[0] ? normFrame(images[0]) : null,
    });
    setAdded(true); setFlash(true);
  };
  const clampQty = (v) => Math.max(1, Math.min(MAX_QTY, Math.floor(Number(v)) || 1));

  return (
    <>
    <article className="detail">
      <Gallery key={`${p.id}:${opts ? sel.color || '' : ''}`} images={images} name={loc(p, 'name')} />
      <div className="info">
        <p className="crumbs"><Link to="/products">{t('nav.products')}</Link>{p.categories && <><IconChevron className="i-dir crumb-sep" width={14} height={14} /><Link to={`/products?category=${p.categories.slug}`}>{loc(p.categories, 'name')}</Link></>}</p>
        <h1 className="pd-title">{loc(p, 'name')}</h1>
        <Price product={p} large />
        {saving > 0 && <p className="saving">{t('product.youSave')} {money(saving)}</p>}
        <p className={`avail ${available ? 'ok' : 'bad'}`} role="status"><span className="avail-dot" aria-hidden="true" />{available ? t('product.available') : t('product.allUnavailable')}</p>
        {loc(p, 'description') && <p className="desc">{loc(p, 'description')}</p>}

        {hasVariants && (opts
          ? <VariantPicker variants={p.product_variants} opts={opts} sel={sel} onChange={(n) => { setSel(n); setAdded(false); }} missing={missing} shake={shake} sizeAction={guideButton} />
          : (
            <fieldset className="variants">
              <legend>{t('product.choose')}</legend>
              {p.product_variants.map((v) => (
                <button key={v.id} type="button" disabled={!v.is_available} aria-pressed={v.id === variantId}
                  className={`variant${v.id === variantId ? ' active' : ''}${v.is_available ? '' : ' off'}`} onClick={() => setVariantId(v.id)}>
                  {loc(v, 'label')}{!v.is_available && <small> — {t('product.unavailable')}</small>}
                </button>
              ))}
            </fieldset>
          ))}

        {guide && !(hasVariants && opts?.sizes.length) && <div className="sg-standalone">{guideButton}</div>}
        {guide && <SizeGuide guide={guide} open={guideOpen} onClose={closeGuide} variants={p.product_variants}
          colorKey={opts ? sel.color : null} needsColor={!!opts?.colors.length} selected={sel.size} onChoose={chooser} />}

        <div className="buy" id="buy-box">
          <div className="field narrow"><label htmlFor="qty">{t('product.qty')}</label>
            <div className="stepper stepper-input">
              <button type="button" onClick={() => setQty(clampQty(qty - 1))} disabled={qty <= 1} aria-label={t('cart.decrease')}><IconMinus width={18} height={18} /></button>
              <input id="qty" type="number" min="1" max={MAX_QTY} value={qty} inputMode="numeric" onChange={(e) => setQty(clampQty(e.target.value))} />
              <button type="button" onClick={() => setQty(clampQty(qty + 1))} disabled={qty >= MAX_QTY} aria-label={t('cart.increase')}><IconPlus width={18} height={18} /></button>
            </div>
          </div>
          <button className={`btn btn-primary btn-lg buy-btn${flash ? ' is-added' : ''}`} disabled={!available} onClick={onAdd}>
            {flash ? <><IconCheck width={20} height={20} className="pop-in" />{t('product.added')}</> : <><IconBag width={20} height={20} />{t('product.add')}</>}
          </button>
          <FavoriteButton product={p} className="fav-inline" />
        </div>
        {available && needVariant && !comboOff && (opts
          ? missing.length > 0 && <p className={`hint${tried ? ' bad' : ''}`} role={tried ? 'alert' : undefined}>{t(missing.length === 2 ? 'product.pickBoth' : missing[0] === 'color' ? 'product.pickColor' : 'product.pickSize')}</p>
          : <p className="hint">{t('product.pickVariant')}</p>)}
        {(comboOff || (opts && needVariant && missing.length === 0)) && <p className="hint bad" role="alert">{t('product.comboUnavailable')}</p>}
        {added && <p className="added-note" role="status"><IconCheck width={18} height={18} />{t('product.added')} — <Link to="/cart">{t('product.viewCart')}</Link></p>}

        <ul className="perks">
          {[[IconBox, 'cod', 'codText'], [IconTruck, 'nation', 'nationText'], [IconPhone, 'confirm', 'confirmText']].map(([Icon, h, d]) => (
            <li key={h}><span className="perk-ico"><Icon width={20} height={20} /></span><span><strong>{t(`home.${h}`)}</strong><small>{t(`home.${d}`)}</small></span></li>
          ))}
        </ul>
        <FreeShippingInfo />
        <p className="ship-note">{t('product.feeNote')}</p>
        <p className="ship-note"><Link to="/delivery#returns">{t('product.returnsLink')}</Link></p>
      </div>
    </article>
    <StickyBuy p={p} canAdd={canAdd} needVariant={needVariant} onAdd={onAdd} />
    <Related product={p} />
    </>
  );
}

// Same-category products (never the current one). Hidden when there are none or the request fails.
function Related({ product }) {
  const { t } = useSettings();
  const state = useAsync(() => listRelated(product, 4), [product.id]);
  const reveal = useReveal();                         // the cards sit below the fold: fade in once when they scroll into view
  if (!state.data || state.data.length === 0) return null;
  return (
    <section {...reveal} aria-labelledby="h-related">
      <div className="row-head"><h2 id="h-related">{t('product.related')}</h2></div>
      <div className="grid">{state.data.map((x, k) => <ProductCard key={x.id} product={x} index={k} />)}</div>
    </section>
  );
}

// Phones: while the real "add to cart" box is off-screen, keep the main action reachable above the bottom navigation.
function StickyBuy({ p, canAdd, needVariant, onAdd }) {
  const { t, loc, money } = useSettings();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById('buy-box');
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => { document.body.classList.toggle('has-sticky-buy', show); return () => document.body.classList.remove('has-sticky-buy'); }, [show]);
  if (!show) return null;
  const go = needVariant ? () => document.querySelector('.options, .variants')?.scrollIntoView({ block: 'center', behavior: scrollBehavior() }) : onAdd;
  return (
    <div className="sticky-buy" role="region" aria-label={t('product.add')}>
      <div className="sb-info"><strong className="sb-name">{loc(p, 'name')}</strong><span className="sb-price">{money(unitPrice(p))}</span></div>
      <button type="button" className="btn btn-primary" disabled={!needVariant && !canAdd} onClick={go}>{needVariant ? t('product.choose') : t('product.add')}</button>
    </div>
  );
}
