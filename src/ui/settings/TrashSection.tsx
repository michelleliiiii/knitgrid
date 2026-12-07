import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TRASH_DAYS, trashDaysLeft, trashName } from '../../core/library/trash';
import type { TrashEntry } from '../../core/model/types';
import { nowIso } from '../../state/ids';
import { useTrash } from '../../state/trashStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { formatDateTime } from '../format';

/**
 * Recently deleted (owner 2026-12-06): deleted charts, projects, yarns and gauges
 * stay TRASH_DAYS days. Restore puts one back (a yarn or gauge is linked again
 * where it was used); Delete now and Empty remove them for good.
 */
export function TrashSection() {
  const { t, i18n } = useTranslation('settings');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const { entries, load, restore, remove, empty } = useTrash();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<TrashEntry | 'all' | null>(null);
  const now = nowIso();

  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<void>) => {
    try { await action(); } catch (e) { console.error(e); toast(tc('errors.saveFailed'), 'error'); }
  };

  const doRestore = (e: TrashEntry) => run(async () => {
    const result = await restore(e.kind, e.entityId);
    if (result === 'restored') toast(t('trash.restored', { name: trashName(e) }));
    else if (result === 'exists') toast(t('trash.exists', { name: trashName(e) }), 'error');
  });

  return (
    <section className="kg-card">
      <h2 className="kg-card__title">{t('trash.title')}</h2>
      <p>{t('trash.text', { days: TRASH_DAYS })}</p>
      <button type="button" className="kg-btn" onClick={() => { void load(); setOpen(true); }}>
        {t('trash.open', { count: entries.length })}
      </button>

      <Sheet open={open} title={t('trash.title')} onClose={() => setOpen(false)}>
        {entries.length === 0 ? <p className="kg-empty">{t('trash.empty')}</p> : (
          <>
            <ul className="kg-list kg-trash">
              {entries.map((e) => (
                <li key={`${e.kind}:${e.entityId}`} className="kg-trash__row">
                  <span className="kg-row__main">
                    <span className="kg-row__title">{trashName(e)}</span>
                    <span className="kg-row__sub">{t(`trash.kinds.${e.kind}`)} · {t('trash.deleted', { date: formatDateTime(e.deletedAt, i18n.language) })}</span>
                    <span className="kg-row__sub">{t('trash.daysLeft', { count: trashDaysLeft(e, now) })}</span>
                  </span>
                  <span className="kg-trash__actions">
                    <button type="button" className="kg-btn" onClick={() => void doRestore(e)}>{t('trash.restore')}</button>
                    <button type="button" className="kg-btn kg-btn--danger-plain" onClick={() => setConfirm(e)}
                      aria-label={t('trash.deleteNowLabel', { name: trashName(e) })}>{t('trash.deleteNow')}</button>
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setConfirm('all')}>{t('trash.emptyAll')}</button>
          </>
        )}
      </Sheet>

      <ConfirmDialog open={confirm !== null} danger confirmLabel={tc('action.delete')} onCancel={() => setConfirm(null)}
        title={confirm === 'all' ? t('trash.emptyTitle', { count: entries.length }) : t('trash.deleteTitle', { name: confirm ? trashName(confirm) : '' })}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (c === 'all') void run(empty);
          else if (c) void run(() => remove(c.kind, c.entityId));
        }}>
        <p>{t('trash.forGood')}</p>
      </ConfirmDialog>
    </section>
  );
}
