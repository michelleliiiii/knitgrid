import { useTranslation } from 'react-i18next';

/** The round tick of a row in select mode. */
export function SelectMark({ on }: { on: boolean }) {
  return (
    <span className={`kg-select-mark${on ? ' kg-select-mark--on' : ''}`} aria-hidden="true">
      {on && (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
    </span>
  );
}

/**
 * Multiple selection (owner 2026-12-06): the bar under the list while selecting
 * charts or projects: how many, Move to folder…, Delete, Done.
 */
export function SelectBar({ count, onMove, onDelete, onDone }: {
  count: number; onMove: () => void; onDelete: () => void; onDone: () => void;
}) {
  const { t } = useTranslation('library');
  return (
    <div className="kg-select-bar" role="toolbar" aria-label={t('select.bar')}>
      <span className="kg-select-bar__count" role="status">{t('select.count', { count })}</span>
      <button type="button" className="kg-btn" disabled={count === 0} onClick={onMove}>{t('select.move')}</button>
      <button type="button" className="kg-btn kg-btn--danger" disabled={count === 0} onClick={onDelete}>{t('select.delete')}</button>
      <button type="button" className="kg-btn kg-btn--primary" onClick={onDone}>{t('select.done')}</button>
    </div>
  );
}
