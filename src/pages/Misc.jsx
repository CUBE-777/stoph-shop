import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext.jsx';
import { usePageMeta } from '../lib/meta.js';
import { StateView } from '../components/ui.jsx';
import { IconArrow, IconBox, IconCheck, IconCopy, IconMail, IconPhone, IconWhatsapp } from '../components/Icons.jsx';
import { scrollBehavior } from '../lib/motion.js';
import { useContactWhatsapp } from '../lib/contact.js';

export function OrderSuccess() {
  const { t, money } = useSettings();
  usePageMeta({ title: t('success.title'), noindex: true });
  const { state } = useLocation();
  const [copied, setCopied] = useState(false);
  if (!state?.orderNumber) return <Navigate to="/" replace />;
  const copy = async () => {
    try { await navigator.clipboard.writeText(state.trackingCode); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable: the code stays selectable */ }
  };
  return (
    <section className="success" role="status">
      <span className="success-badge" aria-hidden="true"><IconCheck width={34} height={34} /></span>
      <h1>{t('success.title')}</h1>
      <p className="success-thanks">{t('success.thanks')}</p>
      <dl className="success-facts">
        <div><dt>{t('success.number')}</dt><dd dir="ltr">#{state.orderNumber}</dd></div>
        <div><dt>{t('success.total')}</dt><dd>{money(state.total)}</dd></div>
      </dl>
      {state.trackingCode && (
        <div className="track-card">
          <p className="track-label">{t('success.tracking')}</p>
          <div className="track-code-row">
            <strong dir="ltr" className="code">{state.trackingCode}</strong>
            <button type="button" className="btn btn-sm" onClick={copy}>{copied ? <><IconCheck width={16} height={16} />{t('success.copied')}</> : <><IconCopy width={16} height={16} />{t('success.copy')}</>}</button>
          </div>
          <p className="muted">{t('success.trackHint')}</p>
          <Link className="more-link" to={`/track?code=${state.trackingCode}`}>{t('success.trackLink')}<IconArrow className="i-dir" width={18} height={18} /></Link>
        </div>
      )}
      <p className="success-next"><IconPhone width={18} height={18} />{t('success.next')}</p>
      <p className="success-next"><IconBox width={18} height={18} />{t('success.codReminder')}</p>
      <Link className="btn btn-primary btn-lg" to="/products">{t('success.continue')}</Link>
    </section>
  );
}

export function Info() {
  const { t } = useSettings();
  const { hash } = useLocation();
  // /delivery#returns: the layout scrolls to the top on navigation, so jump to the section right after it
  useEffect(() => {
    if (!hash) return undefined;
    const id = setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }), 80);
    return () => clearTimeout(id);
  }, [hash]);
  usePageMeta({ title: t('info.title'), description: t('meta.delivery'), path: '/delivery' });
  return (
    <article className="prose">
      <div className="page-head"><h1>{t('info.title')}</h1></div>
      <div className="info-grid">
        {['delivery', 'payment', 'confirm', 'returns'].map((k) => (
          <section key={k} id={k} className="info-card"><h2>{t(`info.${k}H`)}</h2><p>{t(`info.${k}`)}</p></section>
        ))}
      </div>
    </article>
  );
}

export function Contact() {
  const { t } = useSettings();
  usePageMeta({ title: t('contact.title'), description: t('meta.contact'), path: '/contact' });
  const phone = import.meta.env.VITE_CONTACT_PHONE;
  const { digits: waDigits, loading: waLoading } = useContactWhatsapp();
  const wa = waDigits ? `+${waDigits}` : '';
  const email = import.meta.env.VITE_CONTACT_EMAIL;
  return (
    <article className="prose">
      <div className="page-head"><h1>{t('contact.title')}</h1></div>
      {!waLoading && !phone && !wa && !email && <StateView kind="empty" title={t('contact.title')}><p>{t('contact.none')}</p></StateView>}
      <ul className="contact-cards">
        {phone && <li><a href={`tel:${phone.replace(/\s/g, '')}`}><span className="perk-ico"><IconPhone width={22} height={22} /></span><span><small>{t('contact.phone')}</small><strong dir="ltr">{phone}</strong></span></a></li>}
        {waDigits && <li><a href={`https://wa.me/${waDigits}`} target="_blank" rel="noopener noreferrer"><span className="perk-ico"><IconWhatsapp width={22} height={22} /></span><span><small>{t('contact.whatsapp')}</small><strong dir="ltr">{wa}</strong></span></a></li>}
        {email && <li><a href={`mailto:${email}`}><span className="perk-ico"><IconMail width={22} height={22} /></span><span><small>{t('contact.email')}</small><strong dir="ltr">{email}</strong></span></a></li>}
      </ul>
    </article>
  );
}

export function NotFound() {
  const { t } = useSettings();
  usePageMeta({ title: t('notfound.title'), noindex: true });
  return (
    <StateView kind="search" title={t('notfound.title')} actions={<Link className="btn btn-primary" to="/">{t('notfound.home')}</Link>}>
      <p>{t('notfound.body')}</p>
    </StateView>
  );
}
