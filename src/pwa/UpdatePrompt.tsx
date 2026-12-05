import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * Registers the service worker (offline support, D-01) and shows a small banner
 * when the app is ready offline or a new version is waiting. Updates are never
 * applied silently, so an update cannot reload the page in the middle of work.
 */
export function UpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh && !offlineReady) return null;

  return (
    <div className="kg-banner" role="status">
      <span className="kg-banner__text">
        {needRefresh ? t('pwa.updateAvailable') : t('pwa.offlineReady')}
      </span>
      {needRefresh ? (
        <>
          <button type="button" className="kg-btn kg-btn--primary" onClick={() => void updateServiceWorker(true)}>
            {t('pwa.reload')}
          </button>
          <button type="button" className="kg-btn" onClick={() => setNeedRefresh(false)}>
            {t('pwa.later')}
          </button>
        </>
      ) : (
        <button type="button" className="kg-btn" onClick={() => setOfflineReady(false)}>
          {t('pwa.dismiss')}
        </button>
      )}
    </div>
  );
}
