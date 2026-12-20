import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { useAsync } from '../lib/hooks.js';
import { Async, Field, Logo } from '../components/ui.jsx';
import { errorKey } from '../lib/supabase.js';
import { FREE_SHIPPING_MODES, GENERIC_STATUS_TARGETS, ORDER_STATUSES, normalizeWhatsappNumber, validateFreeShipping, whatsappMessage, whatsappUrl } from '../lib/shop.js';
import { CancelReturnPanel, OrderReturnsList, Pager } from './Returns.jsx';
import MiniBars from './MiniBars.jsx';
import { fillDays, productAttention, reportKpis } from '../lib/adminStats.js';
import { useAdmin } from './context.js';
import { getContactWhatsapp, getFreeShipping } from '../services/catalog.js';
import { InstallCard } from './Pwa.jsx';
import {
  ORDERS_PAGE, adminCategories, adminOrder, adminOrders, adminProducts, adminFreeShipping, adminReport, adminShipping, dashboard, deleteCategory, deleteShipping, orderHistory,
  adminContactWhatsapp, saveCategory, saveContactWhatsapp, saveFreeShipping, saveShipping, setOrderStatus, signIn, updatePassword,
} from '../services/admin.js';

export function Login() {
  const { t } = useSettings();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await signIn(f.email.trim(), f.password); } catch { setErr(t('admin.badLogin')); } finally { setBusy(false); }
  };
  return (
    <main className="container main login">
      <form onSubmit={submit} className="admin-form">
        <Logo /><h1>{t('admin.login')}</h1>
        <Field label={t('admin.email')} htmlFor="em"><input id="em" type="email" autoComplete="username" dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
        <Field label={t('admin.password')} htmlFor="pw"><input id="pw" type="password" autoComplete="current-password" dir="ltr" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></Field>
        {err && <p className="bad" role="alert">{err}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? t('common.loading') : t('admin.signin')}</button>
      </form>
    </main>
  );
}

const isoDay = (d) => d.toISOString().slice(0, 10);

// Each block loads on its own: a failure in one (or a missing permission) never blanks the whole dashboard.
function Block({ state, children, empty, isEmpty }) {
  const { t } = useSettings();
  if (state.loading && !state.data) return <p className="state" role="status">…</p>;
  if (state.error) return <p className="bad" role="alert">{t('admin.dash.fail')} <button className="btn btn-ghost" onClick={state.reload}>{t('common.retry')}</button></p>;
  if (isEmpty && isEmpty(state.data)) return <p className="muted">{empty}</p>;
  return children(state.data);
}

export function Dashboard() {
  const { t, lang, money } = useSettings();
  const { can } = useAdmin();
  const state = useAsync(dashboard, []);
  const [from, to] = useMemo(() => { const e = new Date(); return [isoDay(new Date(e.getTime() - 29 * 86400000)), isoDay(e)]; }, []);
  const canReports = can('reports.view');
  const canProducts = can('products.view') || can('products.update') || can('products.create');
  const report = useAsync(() => (canReports ? adminReport(from, to, 'day') : Promise.resolve(null)), [canReports, from, to]);
  const products = useAsync(() => (canProducts ? adminProducts() : Promise.resolve(null)), [canProducts]);
  const recent = useAsync(() => adminOrders({}, 0), []);
  const fmt = (d) => new Date(d).toLocaleString(lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-MA', { dateStyle: 'short', timeStyle: 'short' });
  const reloadAll = () => { state.reload(); report.reload(); products.reload(); recent.reload(); };
  const kpi = reportKpis(report.data);
  const att = useMemo(() => (products.data ? productAttention(products.data) : null), [products.data]);
  const days = useMemo(() => (report.data ? fillDays(report.data.by_period, from, to) : []), [report.data, from, to]);
  return (
    <>
      <div className="row"><h1>{t('admin.nav.dashboard')}</h1><button type="button" className="btn btn-ghost" onClick={reloadAll} disabled={state.loading || recent.loading}>{t('admin.dash.refresh')}</button></div>
      <Async state={state}>
        {(d) => (
          <>
            <div className="stats">
              <Link className="stat" to="/admin/orders"><strong>{d.orders_today}</strong><span>{t('admin.dash.ordersToday')}</span></Link>
              <Link className={`stat${d.pending > 0 ? ' warn' : ''}`} to="/admin/orders"><strong>{d.pending}</strong><span>{t('admin.dash.pendingNow')}</span></Link>
              <div className="stat"><strong>{money(d.delivered_revenue)}</strong><span>{t('admin.dash.revenue')}</span></div>
              <Link className={`stat${(d.open_returns ?? 0) > 0 ? ' warn' : ''}`} to="/admin/returns"><strong>{d.open_returns ?? 0}</strong><span>{t('admin.dash.returns')}</span></Link>
              <div className="stat"><strong>{d.published_products}</strong><span>{t('admin.dash.published')}</span></div>
              <div className={`stat${d.unavailable_products > 0 ? ' warn' : ''}`}><strong>{d.unavailable_products}</strong><span>{t('admin.dash.unavailable')}</span></div>
            </div>

            {canReports && (
              <section aria-label={t('admin.dash.period30')}>
                <h2>{t('admin.dash.period30')}</h2>
                <Block state={report}>
                  {() => (kpi && (
                    <>
                      <div className="stats">
                        <div className="stat"><strong>{money(kpi.salesAmount)}</strong><span>{t('admin.dash.sales30')} · {kpi.salesCount}</span></div>
                        <div className="stat"><strong>{kpi.orders}</strong><span>{t('admin.dash.orders30')}</span></div>
                        <div className="stat"><strong>{kpi.average == null ? '—' : money(kpi.average)}</strong><span>{t('admin.dash.avg')}</span></div>
                      </div>
                      <h3>{t('admin.dash.chart')}</h3>
                      <p className="muted">{kpi.salesAmount > 0 ? t('admin.dash.chartNote') : t('admin.dash.noSales')}</p>
                      {kpi.orders > 0 && <MiniBars rows={days} label={t('admin.dash.chart')} />}
                    </>
                  ))}
                </Block>
              </section>
            )}

            <div className="dash-cols">
              <section aria-label={t('admin.dash.attention')}>
                <h2>{t('admin.dash.attention')}</h2>
                {canProducts ? (
                  <Block state={products}>
                    {() => (att && (att.soldOut.length + att.partial.length === 0 ? <p className="muted">{t('admin.dash.attentionNone')}</p> : (
                      <ul className="attn-list">
                        {att.soldOut.slice(0, 8).map((p) => <li key={p.id}><Link to={`/admin/products/${p.id}`}>{lang === 'fr' ? p.name_fr : p.name_ar}</Link><span className="pill st-cancelled">{t('admin.prod.soldoutTag')}</span></li>)}
                        {att.partial.slice(0, 8).map((p) => <li key={p.id}><Link to={`/admin/products/${p.id}`}>{lang === 'fr' ? p.name_fr : p.name_ar}</Link><span className="pill">{t('admin.prod.partialTag')}</span></li>)}
                      </ul>
                    )))}
                  </Block>
                ) : <p className="muted">{t('admin.dash.attentionNone')}</p>}
                <small className="hint">{t('admin.dash.stockNote')}</small>
              </section>

              <section aria-label={t('admin.dash.recent')}>
                <div className="row-head"><h2>{t('admin.dash.recent')}</h2><Link className="btn btn-ghost" to="/admin/orders">{t('admin.dash.viewAll')}</Link></div>
                <Block state={recent} empty={t('admin.dash.recentEmpty')} isEmpty={(r) => r.rows.length === 0}>
                  {(r) => (
                    <ul className="attn-list">
                      {r.rows.slice(0, 5).map((o) => (
                        <li key={o.id}><Link to={`/admin/orders/${o.id}`} dir="ltr">#{o.order_number}</Link><span className="muted">{o.city} · {money(o.total)} · {fmt(o.created_at)}</span><span className={`pill st-${o.status}`}>{t(`status.${o.status}`)}</span></li>
                      ))}
                    </ul>
                  )}
                </Block>
              </section>
            </div>

            <h2>{t('admin.dash.byStatus')}</h2>
            <ul className="status-list">{ORDER_STATUSES.map((s) => <li key={s}><span>{t(`status.${s}`)}</span><strong>{d.by_status?.[s] || 0}</strong></li>)}</ul>
          </>
        )}
      </Async>
    </>
  );
}

export function Categories() {
  const { t } = useSettings();
  const state = useAsync(adminCategories, []);
  const [draft, setDraft] = useState({ name_ar: '', name_fr: '', sort_order: 0, is_active: true });
  const [msg, setMsg] = useState(null);
  const run = async (fn) => { setMsg(null); try { await fn(); state.reload(); } catch (e) { setMsg(t(errorKey(e))); } };
  return (
    <>
      <h1>{t('admin.nav.categories')}</h1>
      {msg && <p className="bad" role="alert">{msg}</p>}
      <div className="table-wrap"><table>
        <thead><tr><th>{t('admin.cat.nameAr')}</th><th>{t('admin.cat.nameFr')}</th><th>{t('admin.cat.order')}</th><th>{t('common.active')}</th><th>{t('common.actions')}</th></tr></thead>
        <tbody>
          {(state.data || []).map((c) => <CategoryRow key={c.id} c={c} onSave={(v) => run(() => saveCategory(v))} onDelete={() => window.confirm(t('common.confirmDelete')) && run(() => deleteCategory(c.id))} />)}
          <tr>
            <td><input aria-label={t('admin.cat.nameAr')} dir="rtl" value={draft.name_ar} onChange={(e) => setDraft({ ...draft, name_ar: e.target.value })} /></td>
            <td><input aria-label={t('admin.cat.nameFr')} dir="ltr" value={draft.name_fr} onChange={(e) => setDraft({ ...draft, name_fr: e.target.value })} /></td>
            <td><input type="number" aria-label={t('admin.cat.order')} value={draft.sort_order} onChange={(e) => setDraft({ ...draft, sort_order: e.target.value })} /></td>
            <td><input type="checkbox" aria-label={t('common.active')} checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} /></td>
            <td><button className="btn btn-primary" onClick={() => run(async () => { await saveCategory(draft); setDraft({ name_ar: '', name_fr: '', sort_order: 0, is_active: true }); })}>{t('common.add')}</button></td>
          </tr>
        </tbody>
      </table></div>
      {state.data?.length === 0 && <p className="state">{t('admin.cat.empty')}</p>}
    </>
  );
}
function CategoryRow({ c, onSave, onDelete }) {
  const { t } = useSettings();
  const [v, setV] = useState(c);
  return (
    <tr>
      <td><input aria-label={t('admin.cat.nameAr')} dir="rtl" value={v.name_ar} onChange={(e) => setV({ ...v, name_ar: e.target.value })} /></td>
      <td><input aria-label={t('admin.cat.nameFr')} dir="ltr" value={v.name_fr} onChange={(e) => setV({ ...v, name_fr: e.target.value })} /></td>
      <td><input type="number" aria-label={t('admin.cat.order')} value={v.sort_order} onChange={(e) => setV({ ...v, sort_order: e.target.value })} /></td>
      <td><input type="checkbox" aria-label={t('common.active')} checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} /></td>
      <td className="actions"><button className="btn" onClick={() => onSave(v)}>{t('common.save')}</button><button className="btn btn-ghost" onClick={onDelete}>{t('common.delete')}</button></td>
    </tr>
  );
}

export function Orders() {
  const { t, lang, money } = useSettings();
  const empty = { number: '', status: '', phone: '', city: '', from: '', to: '' };
  const [draft, setDraft] = useState(empty);
  const [filters, setFilters] = useState(empty);
  const [q, setQ] = useState('');                 // one box: short digit strings are order numbers, anything else is a phone
  const [adv, setAdv] = useState(false);
  const [page, setPage] = useState(0);
  const state = useAsync(() => adminOrders(filters, page), [JSON.stringify(filters), page]);
  const fmt = (d) => new Date(d).toLocaleString(lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-MA', { dateStyle: 'short', timeStyle: 'short' });
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });
  const fromQuery = (text) => {
    const v = text.trim();
    return /^\d{1,8}$/.test(v) ? { number: v, phone: '' } : { number: '', phone: v };
  };
  const apply = (e) => { e.preventDefault(); setPage(0); setFilters({ ...draft, ...fromQuery(q) }); };
  const pickStatus = (s) => { setPage(0); setDraft({ ...draft, status: s }); setFilters({ ...draft, ...fromQuery(q), status: s }); };
  const reset = () => { setDraft(empty); setFilters(empty); setQ(''); setPage(0); };
  const advActive = !!(filters.city || filters.from || filters.to);
  return (
    <>
      <h1>{t('admin.nav.orders')}</h1>
      <form onSubmit={apply} className="orders-filters" role="search">
        <div className="orders-search">
          <input type="search" aria-label={t('admin.orders.search2')} placeholder={t('admin.orders.search2')} enterKeyHint="search" autoComplete="off" inputMode="search" dir="ltr"
            value={q} onChange={(e) => setQ(e.target.value)} maxLength={20} />
          <button className="btn btn-primary">{t('common.search')}</button>
        </div>
        <div className="chips" role="group" aria-label={t('admin.orders.filter')}>
          <button type="button" className={`chip${filters.status === '' ? ' active' : ''}`} aria-pressed={filters.status === ''} onClick={() => pickStatus('')}>{t('common.all')}</button>
          {ORDER_STATUSES.map((s) => <button type="button" key={s} className={`chip${filters.status === s ? ' active' : ''}`} aria-pressed={filters.status === s} onClick={() => pickStatus(s)}>{t(`status.${s}`)}</button>)}
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost" aria-expanded={adv} aria-controls="adv-filters" onClick={() => setAdv((v) => !v)}>
            {adv ? t('admin.orders.lessFilters') : t('admin.orders.moreFilters')}{advActive && !adv ? ' •' : ''}
          </button>
          <button type="button" className="btn btn-ghost" onClick={reset}>{t('admin.orders.reset')}</button>
        </div>
        {adv && (
          <div id="adv-filters" className="filters-orders">
            <Field label={t('admin.orders.city')} htmlFor="f-city"><input id="f-city" value={draft.city} onChange={set('city')} maxLength={40} /></Field>
            <Field label={t('admin.orders.from')} htmlFor="f-from"><input id="f-from" type="date" value={draft.from} onChange={set('from')} /></Field>
            <Field label={t('admin.orders.to')} htmlFor="f-to"><input id="f-to" type="date" value={draft.to} onChange={set('to')} /></Field>
            <div className="row"><button className="btn btn-primary">{t('common.search')}</button></div>
          </div>
        )}
      </form>
      <Async state={state} empty={advActive || q || filters.status ? t('admin.orders.noMatch') : t('admin.orders.empty')} isEmpty={(d) => d.rows.length === 0}>
        {({ rows: d, total }) => (
          <>
          <p className="muted result-count" aria-live="polite">{total} {t('admin.orders.results')}</p>
          <div className="table-wrap"><table className="cards">
            <thead><tr><th>{t('admin.orders.number')}</th><th>{t('admin.orders.customer')}</th><th>{t('checkout.city')}</th><th>{t('checkout.total')}</th><th>{t('admin.orders.date')}</th><th></th></tr></thead>
            <tbody>{d.map((o) => (
              <tr key={o.id}>
                <td data-label={t('admin.orders.number')} className="c-title" dir="ltr">#{o.order_number}</td>
                <td data-label={t('admin.orders.customer')}>{o.customer_name}<br /><a className="tel" dir="ltr" href={`tel:${o.phone}`}>{o.phone}</a></td>
                <td data-label={t('checkout.city')}>{o.city}</td>
                <td data-label={t('checkout.total')}>{money(o.total)}</td>
                <td data-label={t('admin.orders.date')}>{fmt(o.created_at)}</td>
                <td className="c-actions"><span className={`pill st-${o.status}`}>{t(`status.${o.status}`)}</span> <Link className="btn" to={`/admin/orders/${o.id}`}>{t('common.edit')}</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
          <Pager page={page} total={total} size={ORDERS_PAGE} onPage={setPage} />
          </>
        )}
      </Async>
    </>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { t, lang, loc, money } = useSettings();
  const { can } = useAdmin();
  const state = useAsync(() => adminOrder(id), [id]);
  const hist = useAsync(() => orderHistory(id), [id]);
  const [msg, setMsg] = useState(null);
  const [note, setNote] = useState('');
  const [rk, setRk] = useState(0);
  const fmt = (d) => new Date(d).toLocaleString(lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-MA', { dateStyle: 'short', timeStyle: 'short' });

  const change = async (s) => {
    setMsg(null);
    try { await setOrderStatus(id, s, note); setNote(''); state.reload(); hist.reload(); } catch (e) { setMsg(t(errorKey(e))); }
  };
  return (
    <Async state={state}>
      {(o) => {
        const next = GENERIC_STATUS_TARGETS(o.status, can);
        const forward = next[0] || null;   // primary 'move on' action for the phone action bar
        const wa = whatsappUrl(o.phone, whatsappMessage(lang, {
          firstName: o.customer_name.split(' ')[0], orderNumber: o.order_number,
          items: o.order_items.map((i) => ({ name: loc(i, 'product_name'), variant: loc(i, 'variant_label'), qty: i.quantity })),
          total: Number(o.total), currency: t('common.currency'), city: o.city,
          trackUrl: `${window.location.origin}/track?code=${o.tracking_code}`,
        }));
        return (
          <>
            <p><Link to="/admin/orders">← {t('common.back')}</Link></p>
            <h1 dir="ltr">#{o.order_number} <span className={`pill st-${o.status}`}>{t(`status.${o.status}`)}</span></h1>
            <dl className="contact">
              <dt>{t('admin.orders.customer')}</dt>
              <dd>{o.customer_name} — <a dir="ltr" href={`tel:${o.phone}`}>{o.phone}</a>
                {can('customers.view') && o.customer_id && <> · <Link to={`/admin/customers/${o.customer_id}`}>{t('admin.orders.viewCustomer')}</Link></>}</dd>
              <dt>{t('checkout.city')}</dt><dd>{o.city}</dd>
              <dt>{t('admin.orders.address')}</dt><dd>{o.address}</dd>
              {o.notes && <><dt>{t('admin.orders.notes')}</dt><dd>{o.notes}</dd></>}
              <dt>{t('admin.orders.tracking')}</dt><dd dir="ltr" className="code">{o.tracking_code}</dd>
              {o.coupon_code && <><dt>{t('admin.orders.coupon')}</dt><dd dir="ltr">{o.coupon_code} (−{money(o.coupon_discount)})</dd></>}
            </dl>
            {wa && (
              <p><a className="btn" href={wa} target="_blank" rel="noopener noreferrer">{t('admin.orders.whatsapp')}</a>
                <small className="muted"> {t('admin.orders.whatsappNote')}</small></p>
            )}
            <h2>{t('admin.orders.items')}</h2>
            <div className="table-wrap"><table className="cards cards-items">
              <tbody>{o.order_items.map((i) => (
                <tr key={i.id}>
                  <td className="c-title">{loc(i, 'product_name')}{(i.variant_label_ar || i.variant_label_fr) && <> — {loc(i, 'variant_label')}</>}</td>
                  <td>{money(i.unit_final_price)}{i.discount_per_unit > 0 && <small className="muted"> ({t('product.sale')} −{money(i.discount_per_unit)})</small>}</td>
                  <td>× {i.quantity}</td><td>{money(i.line_total)}</td>
                </tr>))}</tbody>
            </table></div>
            <div className="summary">
              <p className="row"><span>{t('cart.subtotal')}</span><strong>{money(o.subtotal)}</strong></p>
              {o.coupon_discount > 0 && <p className="row"><span>{t('checkout.couponDiscount')}</span><strong>−{money(o.coupon_discount)}</strong></p>}
              <p className="row"><span>{t('checkout.shipping')}</span><strong>{money(o.shipping_fee)}</strong></p>
              <p className="row total"><span>{t('checkout.total')}</span><strong>{money(o.total)}</strong></p>
            </div>

            <section>
              <h2>{t('admin.orders.changeStatus')}</h2>
              {next.length === 0 ? <p className="muted">{t('admin.orders.noNext')}</p> : (
                <>
                  <Field label={t('admin.orders.note')} htmlFor="note"><input id="note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></Field>
                  <div className="row status-actions">{next.map((s) => <button key={s} className="btn" onClick={() => change(s)}>{t(`status.${s}`)}</button>)}</div>
                </>
              )}
              {msg && <p className="bad" role="alert">{msg}</p>}
            </section>

            <CancelReturnPanel order={o} onChanged={() => { state.reload(); hist.reload(); setRk((k) => k + 1); }} />
            <OrderReturnsList orderId={o.id} reloadKey={rk} onChanged={() => { state.reload(); hist.reload(); }} />

            <h2>{t('admin.orders.history')}</h2>
            <Async state={hist}>
              {(h) => (
                <ul className="history">
                  {h.map((r) => (
                    <li key={r.id}>
                      {r.from_status ? <>{t(`status.${r.from_status}`)} → </> : null}<strong>{t(`status.${r.to_status}`)}</strong>{' '}
                      <span className="muted">{fmt(r.created_at)}{!r.changed_by && ` · ${t('admin.orders.system')}`}</span>
                      {r.note && <div className="muted">“{r.note}”</div>}
                    </li>
                  ))}
                </ul>
              )}
            </Async>

            <div className="action-bar" role="group" aria-label={t('admin.orders.nextAction')}>
              <a className="btn" href={`tel:${o.phone}`}>{t('admin.orders.call')}</a>
              {wa && <a className="btn" href={wa} target="_blank" rel="noopener noreferrer">{t('admin.orders.whatsapp')}</a>}
              {forward && <button className="btn btn-primary" onClick={() => change(forward)}>{t(`status.${forward}`)}</button>}
            </div>
          </>
        );
      }}
    </Async>
  );
}

export function Shipping() {
  const { t, money } = useSettings();
  const state = useAsync(adminShipping, []);
  const [draft, setDraft] = useState({ city: '', fee: '' });
  const [msg, setMsg] = useState(null);
  const run = async (fn) => { setMsg(null); try { await fn(); state.reload(); } catch (e) { setMsg(t(errorKey(e))); } };
  return (
    <>
      <h1>{t('admin.nav.shipping')}</h1>
      <FreeShippingSettings />
      {msg && <p className="bad" role="alert">{msg}</p>}
      <div className="table-wrap"><table>
        <thead><tr><th>{t('admin.ship.city')}</th><th>{t('admin.ship.fee')}</th><th>{t('common.active')}</th><th>{t('common.actions')}</th></tr></thead>
        <tbody>
          {(state.data || []).map((r) => <RateRow key={r.id} r={r} onSave={(v) => run(() => saveShipping(v))} onDelete={() => window.confirm(t('common.confirmDelete')) && run(() => deleteShipping(r.id))} />)}
          <tr>
            <td><input aria-label={t('admin.ship.city')} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} maxLength={60} /></td>
            <td><input aria-label={t('admin.ship.fee')} type="number" min="0" step="0.01" value={draft.fee} onChange={(e) => setDraft({ ...draft, fee: e.target.value })} /></td>
            <td></td>
            <td><button className="btn btn-primary" onClick={() => run(async () => { await saveShipping(draft); setDraft({ city: '', fee: '' }); })}>{t('common.add')}</button></td>
          </tr>
        </tbody>
      </table></div>
      <p className="muted">{t('admin.ship.default')} · {money(state.data?.find((r) => r.is_default)?.fee ?? 0)}</p>
    </>
  );
}
function FreeShippingSettings() {
  const { t, money } = useSettings();
  const state = useAsync(adminFreeShipping, []);
  const [mode, setMode] = useState('off');
  const [min, setMin] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!state.data) return;
    setMode(FREE_SHIPPING_MODES.includes(state.data.mode) ? state.data.mode : 'off');
    setMin(Number(state.data.min) > 0 ? String(state.data.min) : '');
  }, [state.data]);
  const save = async (e) => {
    e.preventDefault(); setMsg(null);
    const bad = validateFreeShipping({ mode, min });
    if (bad) { setMsg({ bad: true, text: t(bad) }); return; }
    setBusy(true);
    try {
      await saveFreeShipping(mode, min);
      getFreeShipping({ force: true }).catch(() => {});   // refresh the shop-side cache in this tab
      state.reload();
      setMsg({ bad: false, text: t('common.saved') });
    } catch (err) { setMsg({ bad: true, text: t(errorKey(err)) }); } finally { setBusy(false); }
  };
  const cur = state.data;
  const curText = !cur ? '' : cur.mode === 'all' ? t('admin.fs.cur.all') : cur.mode === 'min' && Number(cur.min) > 0 ? t('admin.fs.cur.min').replace('{amount}', money(cur.min)) : t('admin.fs.cur.off');
  return (
    <form className="admin-form fs-admin" onSubmit={save} aria-labelledby="fs-title" noValidate>
      <h2 id="fs-title">{t('admin.fs.title')}</h2>
      <p className="muted">{t('admin.fs.intro')}</p>
      {state.error && <p className="bad" role="alert">{t('admin.fs.unavailable')}</p>}
      {cur && <p><strong>{t('admin.fs.current')}:</strong> {curText}</p>}
      <fieldset className="fs-modes" disabled={busy || !!state.error}>
        {FREE_SHIPPING_MODES.map((m) => (
          <label key={m} className={`fs-mode${mode === m ? ' on' : ''}`}>
            <input type="radio" name="fs-mode" value={m} checked={mode === m} onChange={() => { setMode(m); setMsg(null); }} />
            <span><strong>{t(`admin.fs.${m}`)}</strong><small>{t(`admin.fs.${m}Help`)}</small></span>
          </label>
        ))}
      </fieldset>
      {mode === 'min' && (
        <Field label={t('admin.fs.minLabel')} htmlFor="fs-min" hint={t('admin.fs.minHint')}>
          <input id="fs-min" type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" dir="ltr" value={min} onChange={(e) => setMin(e.target.value)} disabled={busy} required />
        </Field>
      )}
      {msg && <p className={msg.bad ? 'bad' : 'ok'} role="status">{msg.text}</p>}
      <button className="btn btn-primary" type="submit" disabled={busy || !!state.error}>{t('common.save')}</button>
    </form>
  );
}

function RateRow({ r, onSave, onDelete }) {
  const { t } = useSettings();
  const [v, setV] = useState(r);
  return (
    <tr>
      <td>{r.is_default ? <em>{t('admin.ship.default')}</em> : <input aria-label={t('admin.ship.city')} value={v.city} onChange={(e) => setV({ ...v, city: e.target.value })} maxLength={60} />}</td>
      <td><input aria-label={t('admin.ship.fee')} type="number" min="0" step="0.01" value={v.fee} onChange={(e) => setV({ ...v, fee: e.target.value })} /></td>
      <td><input type="checkbox" aria-label={t('common.active')} checked={v.is_active} disabled={r.is_default} onChange={(e) => setV({ ...v, is_active: e.target.checked })} /></td>
      <td className="actions"><button className="btn" onClick={() => onSave(v)}>{t('common.save')}</button>{!r.is_default && <button className="btn btn-ghost" onClick={onDelete}>{t('common.delete')}</button>}</td>
    </tr>
  );
}

// Store WhatsApp number (migration 17). Read by the storefront through get_contact_whatsapp; written only with settings.manage.
function WhatsAppSettings() {
  const { t } = useSettings();
  const state = useAsync(adminContactWhatsapp, []);
  const [val, setVal] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (typeof state.data === 'string') setVal(state.data ? `+${state.data}` : ''); }, [state.data]);
  const save = async (e) => {
    e.preventDefault(); setMsg(null);
    const n = normalizeWhatsappNumber(val);
    if (n === null) { setMsg({ bad: true, text: t('err.invalid_whatsapp') }); return; }
    setBusy(true);
    try {
      await saveContactWhatsapp(n);
      getContactWhatsapp({ force: true }).catch(() => {});   // refresh the shop-side cache in this tab
      state.reload();
      setMsg({ bad: false, text: t('common.saved') });
    } catch (err) { setMsg({ bad: true, text: t(errorKey(err)) }); } finally { setBusy(false); }
  };
  const cur = typeof state.data === 'string' ? state.data : '';
  return (
    <form className="admin-form" onSubmit={save} aria-labelledby="wa-title" noValidate>
      <h2 id="wa-title">{t('admin.wa.title')}</h2>
      <p className="muted">{t('admin.wa.intro')}</p>
      {state.error && <p className="bad" role="alert">{t('admin.wa.unavailable')}</p>}
      {!state.error && !state.loading && <p><strong>{t('admin.wa.current')}:</strong> {cur ? <span dir="ltr">+{cur}</span> : <span className="muted">{t('admin.wa.none')}</span>}</p>}
      <Field label={t('admin.wa.label')} htmlFor="wa-num" hint={t('admin.wa.hint')}>
        <input id="wa-num" type="tel" inputMode="tel" autoComplete="off" dir="ltr" placeholder="+212 6 12 34 56 78" maxLength={24} value={val} onChange={(e) => { setVal(e.target.value); setMsg(null); }} disabled={busy || !!state.error} />
      </Field>
      {msg && <p className={msg.bad ? 'bad' : 'ok'} role="status">{msg.text}</p>}
      <div className="row-actions">
        <button className="btn btn-primary" type="submit" disabled={busy || !!state.error}>{t('common.save')}</button>
        {cur && <a className="btn" href={`https://wa.me/${cur}`} target="_blank" rel="noopener noreferrer">{t('admin.wa.test')}</a>}
      </div>
    </form>
  );
}

export function Settings() {
  const { t, lang, setLang, theme, setTheme } = useSettings();
  const { pwa, can } = useAdmin();
  const [pw, setPw] = useState('');
  const [pwMsg, setPwMsg] = useState(null);
  const savePw = async (e) => {
    e.preventDefault(); setPwMsg(null);
    if (pw.length < 10) { setPwMsg({ bad: true, text: t('admin.pw.short') }); return; }
    try { await updatePassword(pw); setPw(''); setPwMsg({ bad: false, text: t('common.saved') }); } catch (err) { setPwMsg({ bad: true, text: t(errorKey(err)) }); }
  };
  return (
    <>
      <h1>{t('admin.nav.settings')}</h1>
      <div className="two">
        <Field label={t('admin.settings.lang')} htmlFor="lg">
          <select id="lg" value={lang} onChange={(e) => setLang(e.target.value)}><option value="ar">العربية</option><option value="fr">Français</option></select>
        </Field>
        <Field label={t('admin.settings.theme')} htmlFor="th">
          <select id="th" value={theme} onChange={(e) => setTheme(e.target.value)}><option value="dark">{t('theme.dark')}</option><option value="light">{t('theme.light')}</option></select>
        </Field>
      </div>
      <p className="muted">{t('admin.settings.note')}</p>
      {pwa && <InstallCard pwa={pwa} />}
      {can('settings.manage') && <WhatsAppSettings />}
      <form onSubmit={savePw} className="admin-form">
        <h2>{t('admin.pw.title')}</h2>
        <Field label={t('admin.pw.new')} htmlFor="newpw"><input id="newpw" type="password" autoComplete="new-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        {pwMsg && <p className={pwMsg.bad ? 'bad' : 'ok'} role="status">{pwMsg.text}</p>}
        <button className="btn">{t('common.save')}</button>
      </form>
    </>
  );
}
