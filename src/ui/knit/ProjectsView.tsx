import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  chartSnapshot, isFinished, progress, replaceSnapshot, restartProgress, snapshotSizeChanged, totalRows,
} from '../../core/knit/tracker';
import type { KnitProject } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';
import { CellsThumb } from '../components/CellsThumb';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TextField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { useLongPress } from '../components/useLongPress';
import { formatDateTime } from '../format';
import { openProject } from './knitRoute';

type Dialog =
  | { kind: 'actions' | 'rename' | 'restart' | 'update' | 'delete'; project: KnitProject }
  | null;

/** "Row 12 of 40 · 28 %", "Finished", or "Row 12" (KNT-02). */
function useProgressText() {
  const { t } = useTranslation('knit');
  return (p: KnitProject) => {
    const total = totalRows(p);
    if (total === null) return t('list.progressNoTotal', { row: p.currentRow });
    if (isFinished(p)) return t('list.finished', { total });
    return t('list.progress', { row: p.currentRow, total, percent: Math.floor((progress(p) ?? 0) * 100) });
  };
}

/** One project: a tap opens it; holding it (or ⋯) shows the actions (same as the chart list). */
function ProjectRow({ project, onActions }: { project: KnitProject; onActions: () => void }) {
  const { t, i18n } = useTranslation('knit');
  const progressText = useProgressText();
  const press = useLongPress(() => openProject(project.id), onActions);
  const s = project.chart;
  return (
    <li className="kg-row-wrap">
      <button type="button" className="kg-row kg-row--press kg-project-row" {...press}>
        <span className="kg-project-row__thumb">
          {s && <CellsThumb width={s.width} height={s.height} cells={s.cells} palette={s.palette} size={44} />}
        </span>
        <span className="kg-row__main">
          <span className="kg-row__title">{project.name}</span>
          <span className="kg-row__sub">{s ? progressText(project) : `${t('list.counterOnly')} · ${progressText(project)}`}</span>
          <span className="kg-row__sub">
            {project.lastOpenedAt ? t('list.opened', { date: formatDateTime(project.lastOpenedAt, i18n.language) }) : t('list.notOpened')}
          </span>
        </span>
      </button>
      <button type="button" className="kg-row__more-btn" onClick={onActions}
        aria-label={t('list.more', { name: project.name })} title={t('list.more', { name: project.name })}>⋯</button>
    </li>
  );
}

/** Project list (KNT-02): newest opened first; open, rename, duplicate, restart, update chart (KNT-03), delete. */
export function ProjectsView() {
  const { t } = useTranslation('knit');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const { projects, charts, saveProject, duplicateProject, deleteProject } = useLibrary();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [newName, setNewName] = useState('');

  const list = useMemo(() => [...projects].sort((a, b) =>
    (b.lastOpenedAt ?? b.updatedAt).localeCompare(a.lastOpenedAt ?? a.updatedAt)), [projects]);

  const run = async (action: () => Promise<unknown>, done?: string) => {
    setDialog(null);
    try {
      await action();
      if (done) toast(done);
    } catch (e) {
      console.error(e);
      toast(tc('errors.saveFailed'), 'error');
    }
  };

  const p = dialog?.project;
  // KNT-03: only when the chart the project came from is still in the Library.
  const origin = p?.chart?.originChartId ? charts.find((c) => c.id === p.chart!.originChartId) : undefined;
  const fresh = origin ? chartSnapshot(origin) : null;

  return (
    <section>
      {list.length === 0 ? <p className="kg-empty">{t('list.empty')}</p> : (
        <ul className="kg-list">
          {list.map((x) => <ProjectRow key={x.id} project={x} onActions={() => setDialog({ kind: 'actions', project: x })} />)}
        </ul>
      )}

      <Sheet open={dialog?.kind === 'actions'} title={p?.name ?? ''} onClose={() => setDialog(null)}>
        {dialog?.kind === 'actions' && p && (
          <div className="kg-actions">
            <button type="button" className="kg-btn kg-btn--block" onClick={() => { setNewName(p.name); setDialog({ kind: 'rename', project: p }); }}>
              {t('list.rename')}
            </button>
            <button type="button" className="kg-btn kg-btn--block"
              onClick={() => void run(() => duplicateProject(p.id, t('list.copyName', { name: p.name })))}>
              {t('list.duplicate')}
            </button>
            <button type="button" className="kg-btn kg-btn--block" onClick={() => setDialog({ kind: 'restart', project: p })}>
              {t('list.restart')}
            </button>
            {origin && (
              <button type="button" className="kg-btn kg-btn--block" onClick={() => setDialog({ kind: 'update', project: p })}>
                {t('list.updateChart')}
              </button>
            )}
            <button type="button" className="kg-btn kg-btn--block kg-btn--danger-plain" onClick={() => setDialog({ kind: 'delete', project: p })}>
              {t('list.delete')}
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={dialog?.kind === 'rename'} title={t('list.renameTitle')} onClose={() => setDialog(null)}
        submitDisabled={newName.trim() === ''}
        onSubmit={() => { if (p) void run(() => saveProject({ ...p, name: newName.trim() })); }}>
        {dialog?.kind === 'rename' && (
          <TextField label={t('list.name')} value={newName} onChange={setNewName} autoFocus maxLength={100}
            error={newName.trim() === '' ? t('list.nameRequired') : null} />
        )}
      </Sheet>

      <ConfirmDialog open={dialog?.kind === 'restart'} title={t('list.restartTitle', { name: p?.name ?? '' })}
        confirmLabel={t('list.restartConfirm')} onCancel={() => setDialog(null)}
        onConfirm={() => { if (p) void run(() => saveProject(restartProgress(p))); }}>
        <p>{t('list.restartText')}</p>
      </ConfirmDialog>

      <ConfirmDialog open={dialog?.kind === 'update' && !!fresh} title={t('list.updateTitle', { name: p?.name ?? '' })}
        confirmLabel={t('list.updateConfirm')} onCancel={() => setDialog(null)}
        onConfirm={() => { if (p && fresh) void run(() => saveProject(replaceSnapshot(p, fresh)), t('list.updated')); }}>
        <p>
          {p?.chart && fresh && snapshotSizeChanged(p, fresh)
            ? t('list.updateSizeText', { width: fresh.width, height: fresh.height, oldWidth: p.chart.width, oldHeight: p.chart.height })
            : t('list.updateText', { chart: origin?.name ?? '' })}
        </p>
      </ConfirmDialog>

      <ConfirmDialog open={dialog?.kind === 'delete'} danger title={t('list.deleteTitle', { name: p?.name ?? '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => { if (p) void run(() => deleteProject(p.id)); }}>
        <p>{t('list.deleteText')}</p>
      </ConfirmDialog>
    </section>
  );
}
