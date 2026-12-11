import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { makeBackup, markBackedUp } from '../../state/backupActions';
import { useBackupFolder } from '../../state/backupFolder';
import type { ExportedBackup } from '../../storage/backup';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { shareOrDownload } from './share';

interface Pending {
  backup: ExportedBackup;
  full: boolean;
}

/**
 * Builds a backup and saves it into the backup folder when one is chosen (owner
 * 2026-12-11, Chrome/Edge on a computer), else hands it to the Share sheet or a
 * download (also when the folder cannot be used). If iOS refuses
 * the Share sheet (the tap was too long ago), a dialog asks for one more tap.
 */
export function useBackupExport(onDone?: () => void) {
  const { t } = useTranslation('library');
  const toast = useToast((s) => s.show);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  const deliver = async ({ backup, full }: Pending) => {
    const folder = useBackupFolder.getState();
    if (folder.name) {
      try {
        await folder.write(backup.fileName, backup.bytes, true);
        setPending(null);
        if (full) await markBackedUp();
        toast(t('backup.folder.saved', { file: backup.fileName, folder: folder.name }));
        onDone?.();
        return;
      } catch (e) {
        console.error(e);
        toast(t('backup.folder.writeFailed'), 'error');
        // Falls back to the Share sheet or a download below.
      }
    }
    const result = await shareOrDownload(backup.fileName, backup.bytes, backup.mimeType);
    if (result === 'blocked') { setPending({ backup, full }); return; }
    setPending(null);
    if (result === 'cancelled') return;
    if (full) await markBackedUp(); // only a full backup counts for the reminder
    toast(t('backup.saved', { file: backup.fileName }));
    onDone?.();
  };

  const exportNow = async (selection?: { chartIds: string[]; includeProjects: boolean }) => {
    setBusy(true);
    try {
      await deliver({ backup: await makeBackup(selection), full: !selection });
    } catch (e) {
      console.error(e);
      toast(t('backup.exportFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const prompt = (
    <ConfirmDialog
      open={pending !== null} title={t('backup.readyTitle')} confirmLabel={t('backup.readySave')}
      onCancel={() => setPending(null)}
      onConfirm={() => { if (pending) void deliver(pending).catch((e: unknown) => { console.error(e); toast(t('backup.exportFailed'), 'error'); }); }}
    >
      <p>{t('backup.readyText', { file: pending?.backup.fileName ?? '' })}</p>
    </ConfirmDialog>
  );

  return { exportNow, busy, prompt };
}
