import { Link } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { getCarouselSettings, listBanners, listBestSellers, listCategories, listOnSale, listProducts } from '../services/catalog.js';
import { LogoMark, ProductCard } from '../components/ui.jsx';
import HeroCarousel from '../components/HeroCarousel.jsx';
import { IconArrow, IconBox, IconPhone, IconTruck, Khatim } from '../components/Icons.jsx';
import { CAROUSEL_DEFAULTS, unitPrice } from '../lib/shop.js';
import { imageUrl } from '../lib/supabase.js';
import { frameStyle } from '../lib/framing.js';
import { usePageMeta } from '../lib/meta.js';
import { useReveal } from '../lib/motion.js';

// Branded hero shown when the admin has no eligible banner (or the banners could not be loaded).
// The collage uses REAL products from the catalogue (best sellers, then newest); with none, the brand mark stands alone.
function FallbackHero({ products }) {
  const { t, loc, money } = useSettings();
  const shots = products.slice(0, 3);
  return (
    <section className="hero-fallback">
      <div className="hf-copy">
        <h1><span className="sr">Stoph Shop — </span>{t('home.tagline')}</h1>
        <div className="hf-actions">
          <Link className="btn btn-accent btn-lg" to="/products">{t('home.cta')}<IconArrow className="i-dir" width={20} height={20} /></Link>
        </div>
      </div>
      <div className={`hf-art hf-art-${shots.length}`} aria-hidden={shots.length === 0 ? 'true' : undefined}>
        {shots.length === 0
          ? <LogoMark size={132} inverse />
          : shots.map((p, k) => (
            <Link key={p.id} to={`/products/${p.slug}`} className={`hf-shot hf-shot-${k + 1}`} aria-label={loc(p, 'name')}>
              <img src={imageUrl(p.product_images[0].path)} style={frameStyle(p.product_images[0])} alt="" width="360" height="450" decoding="async" loading={k === 0 ? 'eager' : 'lazy'} fetchpriority={k === 0 ? 'high' : 'auto'} />
              {k === 0 && <span className="hf-tag">{money(unitPrice(p))}</span>}
            </Link>
          ))}
        <Khatim className="hf-star" size={72} />
      </div>
    </section>
  );
}

// A product row: horizontal scroll-snap rail on phones, grid on larger screens. Hidden when there is nothing to show.
function Row({ id, title, state, to, band = false }) {
  const { t } = useSettings();
  const reveal = useReveal();
  const more = to && <Link className="more-link" to={to}>{t('home.viewAll')}<IconArrow className="i-dir" width={18} height={18} /></Link>;
  const wrap = (children) => (band ? <section {...reveal} className={`band${reveal.className ? ` ${reveal.className}` : ''}`} aria-labelledby={id}><div className="band-in">{children}</div></section> : <section {...reveal} aria-labelledby={id}>{children}</section>);
  if (state.loading) return wrap(<><div className="row-head"><h2 id={id}>{title}</h2></div><div className="rail rail-skeleton" aria-hidden="true">{[0, 1, 2, 3].map((k) => <div key={k} className="sk-card"><div className="sk sk-media" /><div className="sk sk-line" /><div className="sk sk-line sk-short" /></div>)}</div></>);
  if (state.error || !state.data || state.data.length === 0) return null;
  return wrap(<>
    <div className="row-head"><h2 id={id}>{title}</h2>{more}</div>
    <div className="rail">{state.data.map((p) => <ProductCard key={p.id} product={p} />)}</div>
  </>);
}

export default function Home() {
  const { t, loc } = useSettings();
  const trustReveal = useReveal();
  const catsReveal = useReveal();
  usePageMeta({ title: t('home.cta'), description: t('meta.home'), path: '/' });
  const banners = useAsync(listBanners, []);
  const carousel = useAsync(getCarouselSettings, []);
  const cats = useAsync(listCategories, []);
  const best = useAsync(() => listBestSellers(8), []);
  const fresh = useAsync(() => listProducts({ sort: 'new', limit: 8 }), []);
  const offers = useAsync(() => listOnSale(8), []);
  const picks = useAsync(() => listProducts({ featured: true, limit: 8 }), []);

  const slides = banners.data || [];
  const heroProducts = [...(best.data || []), ...(fresh.data || [])]
    .filter((p, i, a) => p.product_images?.[0] && a.findIndex((x) => x.id === p.id) === i);
  return (
    <>
      {banners.loading ? <div className="hero-carousel hero-skeleton" aria-hidden="true" /> : slides.length > 0
        ? <HeroCarousel banners={slides} settings={carousel.data || CAROUSEL_DEFAULTS} />
        : <FallbackHero products={heroProducts} />}

      <section {...trustReveal} className={`trust${trustReveal.className ? ` ${trustReveal.className}` : ''}`} aria-label={t('home.trustLabel')}>
        {[[IconBox, 'cod', 'codText'], [IconTruck, 'nation', 'nationText'], [IconPhone, 'confirm', 'confirmText']].map(([Icon, h, p]) => (
          <div key={h}><span className="trust-ico"><Icon width={22} height={22} /></span><div><h3>{t(`home.${h}`)}</h3><p>{t(`home.${p}`)}</p></div></div>
        ))}
      </section>

      {cats.data?.length > 0 && (
        <section {...catsReveal} aria-labelledby="h-cats">
          <div className="row-head"><h2 id="h-cats">{t('home.categories')}</h2></div>
          <ul className="cat-tiles">
            {cats.data.map((c, k) => (
              <li key={c.id}>
                <Link className="cat-tile" data-tone={k % 4} to={`/products?category=${c.slug}`}>
                  <span className="cat-name">{loc(c, 'name')}</span>
                  <span className="cat-go" aria-hidden="true"><IconArrow className="i-dir" width={18} height={18} /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Row id="h-best" title={t('home.bestSellers')} state={best} to="/products" />
      <Row id="h-offers" title={t('home.offers')} state={offers} to="/products" band />
      <Row id="h-new" title={t('home.newArrivals')} state={fresh} to="/products?sort=new" />
      <Row id="h-picks" title={t('home.recommended')} state={picks} to="/products" />
    </>
  );
}
