import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cellAspect } from '../../core/gauge/aspect';
import { isFinished, progress, totalRows } from '../../core/knit/tracker';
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
  | { kind: 'actions' | 'rename' | 'delete'; project: KnitProject }
  | null;

/**
 * KNT-02, same for chart and row-counter projects (owner 2026-12-06):
 * "Flat · Row 12 / 40 · 28 %", "Loop · Finished 40 / 40 · 100 %", or "Flat · Row 12" without a total.
 */
function useProgressText() {
  const { t } = useTranslation('knit');
  return (p: KnitProject) => {
    const total = totalRows(p);
    const parts = [t(p.construction === 'loop' ? 'list.loop' : 'list.flat')];
    if (total === null) parts.push(t('list.rowNoTotal', { row: p.currentRow }));
    else {
      parts.push(isFinished(p) ? t('list.finished', { total }) : t('list.row', { row: p.currentRow, total }));
      parts.push(t('list.percent', { percent: Math.floor((progress(p) ?? 0) * 100) }));
    }
    return parts.join(' · ');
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
          {s && <CellsThumb width={s.width} height={s.height} cells={s.cells} palette={s.palette} size={44} aspect={cellAspect(project.gauge ?? s.gauge)} />}
        </span>
        <span className="kg-row__main">
          <span className="kg-row__title">{project.name}</span>
          <span className="kg-row__sub">{progressText(project)}</span>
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

/** Project list (KNT-02): newest opened first; open, rename, duplicate, delete. Restart and update chart live in the tracker settings. */
export function ProjectsView() {
  const { t } = useTranslation('knit');
  const { t: tc } = useTranslation('common');
  const toast = useToast((s) => s.show);
  const { projects, saveProject, duplicateProject, deleteProject } = useLibrary();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [newName, setNewName] = useState('');

  const list = useMemo(() => [...projects].sort((a, b) =>
    (b.lastOpenedAt ?? b.updatedAt).localeCompare(a.lastOpenedAt ?? a.updatedAt)), [projects]);
  const working = list.filter((x) => !isFinished(x));
  const done = list.filter((x) => isFinished(x));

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

  return (
    <section>
      {list.length === 0 ? <p className="kg-empty">{t('list.empty')}</p> : (
        <>
          {/* Projects being knitted first; finished ones in their own list at the bottom (owner 2026-12-06). */}
          {working.length > 0 && (
            <ul className="kg-list" aria-label={t('page.working')}>
              {working.map((x) => <ProjectRow key={x.id} project={x} onActions={() => setDialog({ kind: 'actions', project: x })} />)}
            </ul>
          )}
          {done.length > 0 && (
            <section className="kg-projects-finished">
              <h2 className="kg-card__title">{t('page.finishedList')}</h2>
              <ul className="kg-list">
                {done.map((x) => <ProjectRow key={x.id} project={x} onActions={() => setDialog({ kind: 'actions', project: x })} />)}
              </ul>
            </section>
          )}
        </>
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

      <ConfirmDialog open={dialog?.kind === 'delete'} danger title={t('list.deleteTitle', { name: p?.name ?? '' })}
        confirmLabel={tc('action.delete')} onCancel={() => setDialog(null)}
        onConfirm={() => { if (p) void run(() => deleteProject(p.id)); }}>
        <p>{t('list.deleteText')}</p>
      </ConfirmDialog>
    </section>
  );
}
