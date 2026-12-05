import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackupError } from '../../core/importexport/backupFormat';
import type { ImportReport } from '../../core/importexport/mergeImport';
import { importFile } from '../../state/backupActions';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { formatDateTime } from '../format';
import { ImportReportSheet } from './ImportReportSheet';
import { useBackupExport } from './useBackupExport';

/** Back up and restore (BKP-01, BKP-02), reachable from the Library (LIB-08). */
export function BackupView() {
  const { t, i18n } = useTranslation('library');
  const toast = useToast((s) => s.show);
  const charts = useLibrary((s) => s.charts);
  const lastBackupAt = useSettings((s) => s.settings?.lastBackupAt);
  const [importing, setImporting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [withProjects, setWithProjects] = useState(true);
  const [report, setReport] = useState<ImportReport | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const { exportNow, busy: exporting, prompt } = useBackupExport(() => setPicking(false));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setReport(await importFile(file.name, bytes));
    } catch (e) {
      console.error(e);
      const code = e instanceof BackupError ? e.code : 'importFailed';
      toast(t(`backup.errors.${code}`), 'error');
    } finally {
      setImporting(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const busy = importing || exporting;

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  return (
    <section aria-label={t('page.backup')} className="kg-stack">
      <div className="kg-card">
        <h2 className="kg-card__title">{t('backup.exportTitle')}</h2>
        <p className="kg-muted">
          {lastBackupAt ? t('backup.last', { date: formatDateTime(lastBackupAt, i18n.language) }) : t('backup.never')}
        </p>
        <p className="kg-muted">{t('backup.exportHelp')}</p>
        <div className="kg-actions">
          <button type="button" className="kg-btn kg-btn--primary" disabled={busy} onClick={() => void exportNow()}>
            {t('backup.exportAll')}
          </button>
          <button type="button" className="kg-btn" disabled={busy || charts.length === 0}
            onClick={() => { setSelected(new Set()); setPicking(true); }}>
            {t('backup.exportSelected')}
          </button>
        </div>
      </div>

      <div className="kg-card">
        <h2 className="kg-card__title">{t('backup.importTitle')}</h2>
        <p className="kg-muted">{t('backup.importHelp')}</p>
        <input
          ref={fileInput} type="file" accept=".zip,.json,application/zip,application/json" hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <div className="kg-actions">
          <button type="button" className="kg-btn kg-btn--primary" disabled={busy} onClick={() => fileInput.current?.click()}>
            {t('backup.importButton')}
          </button>
        </div>
        {busy && <p className="kg-muted" role="status">{t('backup.working')}</p>}
      </div>

      <Sheet
        open={picking} title={t('backup.pickTitle')} onClose={() => setPicking(false)}
        submitLabel={t('backup.exportPicked', { count: selected.size })}
        submitDisabled={busy || selected.size === 0}
        onSubmit={() => void exportNow({ chartIds: [...selected], includeProjects: withProjects })}
      >
        <ul className="kg-list">
          {[...charts].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
            <li key={c.id}>
              <label className="kg-row kg-check">
                <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                <span className="kg-row__main">
                  <span className="kg-row__title">{c.name}</span>
                  <span className="kg-row__sub">{c.width} × {c.height}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <label className="kg-check kg-check--plain">
          <input type="checkbox" checked={withProjects} onChange={(e) => setWithProjects(e.target.checked)} />
          <span>{t('backup.withProjects')}</span>
        </label>
      </Sheet>

      {prompt}
      {report && <ImportReportSheet report={report} onClose={() => setReport(null)} />}
    </section>
  );
}
