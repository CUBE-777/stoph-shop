import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext.jsx';
import { applyUpdate, attachManifest, isIos, isStandalone, registerAdminSw } from '../lib/pwa.js';

// One hook: manifest + worker registration, install prompt (Chromium), update availability, online state.
export function usePwa() {
  const [installEvent, setInstallEvent] = useState(null);
  const [installed, setInstalled] = useState(isStandalone());
  const [update, setUpdate] = useState(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const detach = attachManifest();
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e); };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); };
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    registerAdminSw((reg) => setUpdate(reg)).catch(() => { /* unsupported or blocked: the admin works without it */ });
    return () => {
      detach();
      window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
    };
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try { await installEvent.userChoice; } finally { setInstallEvent(null); }   // the event can be used once
  }, [installEvent]);

  return useMemo(() => ({ canInstall: !!installEvent && !installed, installed, install, update, applyUpdate: () => applyUpdate(update), online, ios: isIos() }), [installEvent, installed, install, update, online]);
}

export function InstallButton({ pwa }) {
  const { t } = useSettings();
  if (!pwa.canInstall) return null;
  return <button type="button" className="btn btn-sm" onClick={pwa.install}>{t('pwa.install')}</button>;
}

// Offline notice + update notice, shown under the top bar.
export function PwaBanners({ pwa }) {
  const { t } = useSettings();
  const first = useRef(true);
  useEffect(() => { first.current = false; }, []);
  return (
    <>
      {!pwa.online && <div className="banner" role="alert"><div className="container"><strong>{t('pwa.offline')}</strong></div></div>}
      {pwa.update && (
        <div className="banner" role="status"><div className="container">
          <strong>{t('pwa.update')}</strong>{' '}<button type="button" className="btn btn-primary btn-sm" onClick={pwa.applyUpdate}>{t('pwa.updateNow')}</button>
        </div></div>
      )}
    </>
  );
}

// Settings page card: install button (Android/Desktop), Add-to-Home-Screen steps (iOS), or a hint.
export function InstallCard({ pwa }) {
  const { t } = useSettings();
  return (
    <section className="admin-form" aria-labelledby="pwa-title">
      <h2 id="pwa-title">{t('pwa.title')}</h2>
      <p className="muted">{t('pwa.installHelp')}</p>
      {pwa.installed ? <p className="ok" role="status">{t('pwa.installed')}</p>
        : pwa.canInstall ? <button type="button" className="btn btn-primary" onClick={pwa.install}>{t('pwa.install')}</button>
        : pwa.ios ? <p><strong>{t('pwa.iosTitle')}</strong><br />{t('pwa.iosSteps')}</p>
        : <p className="muted">{t('pwa.notAvailable')}</p>}
    </section>
  );
}
