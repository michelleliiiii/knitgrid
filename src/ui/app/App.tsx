import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { UpdatePrompt } from '../../pwa/UpdatePrompt';
import { hasUnbackedChanges } from '../../core/library/backupReminder';
import { flushOnPageHide } from '../../state/autosave';
import { autosaver } from '../../state/editorStore';
import { useSettings } from '../../state/settingsStore';
import { startApp } from '../../state/startup';
import { Toast } from '../components/Toast';
import { DesignPage } from '../design/DesignPage';
import { KnitPage } from '../knit/KnitPage';
import { LibraryPage } from '../library/LibraryPage';
import { SettingsPage } from '../settings/SettingsPage';
import { Banners } from './Banners';
import { NavBar } from './NavBar';
import { parseSub, type Tab } from './routes';
import { useSyncExternalStore } from 'react';
import { useTab } from './useTab';

const PAGES: Record<Tab, () => ReactNode> = {
  library: LibraryPage,
  design: DesignPage,
  knit: KnitPage,
  settings: SettingsPage,
};

function subscribeHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

type Boot = 'loading' | 'ready' | 'error';

export function App() {
  const { t, i18n } = useTranslation();
  const language = useSettings((s) => s.settings?.language);
  const [tab, setTab] = useTab();
  const [boot, setBoot] = useState<Boot>('loading');

  useEffect(() => {
    startApp().then(
      () => setBoot('ready'),
      (e: unknown) => { console.error(e); setBoot('error'); },
    );
  }, []);

  // Plan §4.8: save immediately when the page is hidden (iOS may suspend the app).
  useEffect(() => flushOnPageHide(autosaver), []);

  // Owner 2026-12-09 (BKP-04): closing or leaving the page with changes made after
  // the last backup asks first. Browsers show their own fixed "Leave site?" text;
  // iPhone Safari and Home Screen apps do not ask at all (the banner still reminds).
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const s = useSettings.getState().settings;
      if (!s || !hasUnbackedChanges(s)) return;
      void autosaver.flush();
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // SET-01: the saved language wins over the browser language after start-up.
  useEffect(() => {
    if (language && i18n.language !== language) void i18n.changeLanguage(language);
  }, [language, i18n]);

  // The editor and the tracker are full screen: no tab bar while a chart or project is open (plan §7.1).
  const sub = useSyncExternalStore(subscribeHash, () => parseSub(window.location.hash));
  const focus = (tab === 'design' || tab === 'knit') && sub !== '';

  const CurrentPage = PAGES[tab];
  return (
    <div className={`kg-shell${focus ? ' kg-shell--focus' : ''}`}>
      <main className="kg-main">
        {boot === 'ready' && <CurrentPage />}
        {boot === 'loading' && <p className="kg-boot" role="status">{t('app.loading')}</p>}
        {boot === 'error' && (
          <div className="kg-boot" role="alert">
            <p><strong>{t('errors.storageUnavailable')}</strong></p>
            <p>{t('errors.storageUnavailableHint')}</p>
          </div>
        )}
      </main>
      {!focus && <NavBar current={tab} onSelect={setTab} />}
      {boot === 'ready' && <Banners />}
      <UpdatePrompt />
      <Toast dismissLabel={t('pwa.dismiss')} />
    </div>
  );
}
