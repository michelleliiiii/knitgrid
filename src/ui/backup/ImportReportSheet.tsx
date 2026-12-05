import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImportReport, ReportItem } from '../../core/importexport/mergeImport';
import { mergeDuplicate } from '../../state/backupActions';
import { useLibrary } from '../../state/libraryStore';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';

interface Props {
  report: ImportReport;
  onClose: () => void;
}

/** What an import did (plan §5.6): counts, lists, and one-tap Merge for possible duplicates. */
export function ImportReportSheet({ report, onClose }: Props) {
  const { t } = useTranslation('library');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const { yarns, projects } = useLibrary();
  const [mergedIds, setMergedIds] = useState<Set<string>>(new Set());

  const label = (i: ReportItem) => `${i.name ?? t(`backup.kinds.${i.kind}`)} (${t(`backup.kinds.${i.kind}`)})`;
  const existingName = (kind: string, id: string) =>
    (kind === 'yarn' ? yarns.find((y) => y.id === id)?.name : projects.find((p) => p.id === id)?.name) ?? id;

  type SectionKey = 'added' | 'updated' | 'keptLocal' | 'merged' | 'skipped' | 'renamed';
  const sections: { key: SectionKey; items: string[] }[] = [
    { key: 'added', items: report.added.map(label) },
    { key: 'updated', items: report.updated.map(label) },
    { key: 'keptLocal', items: report.keptLocal.map(label) },
    { key: 'merged', items: report.merged.map(label) },
    { key: 'skipped', items: report.skipped.map(label) },
    { key: 'renamed', items: report.renamed.map((r) => t('backup.report.renamedItem', { from: r.from, to: r.to })) },
  ];

  const merge = async (kind: 'yarn' | 'project', keepId: string, dropId: string) => {
    try {
      await mergeDuplicate(kind, keepId, dropId);
      setMergedIds(new Set(mergedIds).add(dropId));
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  const nothing = report.added.length + report.updated.length + report.keptLocal.length + report.merged.length +
    report.skipped.length + report.unreadable.length + report.assets.added + report.assets.skipped === 0;

  return (
    <Sheet open title={t('backup.report.title')} onClose={onClose}>
      {nothing && <p>{t('backup.report.empty')}</p>}
      <ul className="kg-summary">
        {sections.map((s) => s.items.length > 0 && (
          <li key={s.key}>
            <details>
              <summary>
                <strong>{t(`backup.report.${s.key}`, { count: s.items.length })}</strong>
              </summary>
              <ul className="kg-summary__items">
                {s.items.map((text, i) => <li key={i} className="kg-selectable">{text}</li>)}
              </ul>
            </details>
          </li>
        ))}
        {report.assets.added + report.assets.skipped > 0 && (
          <li>{t('backup.report.images', { added: report.assets.added, skipped: report.assets.skipped })}</li>
        )}
      </ul>

      {report.possibleDuplicates.length > 0 && (
        <div className="kg-card kg-card--note">
          <h3 className="kg-card__title">{t('backup.report.duplicatesTitle')}</h3>
          <p className="kg-muted">{t('backup.report.duplicatesHelp')}</p>
          <ul className="kg-list">
            {report.possibleDuplicates.map((d) => {
              const kind = d.kind as 'yarn' | 'project';
              const done = mergedIds.has(d.id);
              return (
                <li key={d.id} className="kg-row kg-row--static">
                  <span className="kg-row__main">
                    <span className="kg-row__title">{d.name}</span>
                    <span className="kg-row__sub">{t('backup.report.looksLike', { name: existingName(kind, d.existingId) })}</span>
                  </span>
                  {done ? (
                    <span className="kg-muted">{t('backup.report.mergedDone')}</span>
                  ) : (
                    <button type="button" className="kg-btn" onClick={() => void merge(kind, d.existingId, d.id)}>
                      {t('backup.report.merge')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {report.unreadable.length > 0 && (
        <div className="kg-card kg-card--warning">
          <h3 className="kg-card__title">{t('backup.report.unreadable', { count: report.unreadable.length })}</h3>
          <ul className="kg-summary__items">
            {report.unreadable.map((u, i) => (
              <li key={i} className="kg-selectable">
                {u.name ?? u.file ?? u.id ?? t(`backup.kinds.${u.kind}`)}
                {' — '}{t('backup.report.unreadableReason', { field: u.issues[0]?.path || '—', code: u.issues[0]?.code ?? '' })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
