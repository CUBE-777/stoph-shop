import { Link } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useFavorites } from '../context/FavoritesContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { listProductsByIds } from '../services/catalog.js';
import { Async, ProductCard, StateView } from '../components/ui.jsx';
import { usePageMeta } from '../lib/meta.js';

export default function Favorites() {
  const { t } = useSettings();
  const fav = useFavorites();
  usePageMeta({ title: t('nav.favorites'), noindex: true });
  const key = fav.ids.join(',');
  const state = useAsync(() => listProductsByIds(fav.ids), [key]);
  return (
    <>
      <div className="page-head"><h1>{t('nav.favorites')}</h1><p className="muted">{t('fav.note')}</p></div>
      {fav.ids.length === 0
        ? <StateView kind="empty" heading="h2" title={t('fav.emptyTitle')} actions={<Link className="btn btn-primary" to="/products">{t('home.cta')}</Link>}><p>{t('fav.empty')} {t('fav.emptyHint')}</p></StateView>
        : <Async state={state} skeleton="grid" emptyTitle={t('fav.emptyTitle')} empty={<p>{t('fav.empty')}</p>} isEmpty={(d) => d.length === 0}>{(d) => <div className="grid">{d.map((p, k) => <ProductCard key={p.id} product={p} index={k} priority={k < 2} />)}</div>}</Async>}
    </>
  );
}
