// Backup folder on a computer (owner 2026-12-11, BKP-01 addition).
// Chrome and Edge (File System Access API) can save backups straight into a
// folder the user chose. The browser remembers the folder (its handle is kept
// in IndexedDB, device table); using it again after a restart may need one
// "Allow" click, unless the user picked "Allow on every visit".
// Automatic backup: AUTO_BACKUP_QUIET_MS after the last change, and when the
// page is hidden, a full backup "knitgrid-auto-….zip" is written into the
// folder (only while the browser already allows it: no prompt without a tap);
// the newest AUTO_BACKUP_KEEP of those are kept. It counts as a full backup.
// Safari, Firefox, iPhone and Android have no such API: nothing changes there.

import { create } from 'zustand';
import { autoBackupFileName } from '../core/importexport/backupFormat';
import { AUTO_BACKUP_QUIET_MS, autoBackupsToRemove } from '../core/library/backupFolder';
import { changedSinceBackup } from '../core/library/backupReminder';
import type { IsoDate } from '../core/model/types';
import { deleteDeviceValue, getDeviceValue, setDeviceValue } from '../storage/device';
import { makeBackup, markBackedUp } from './backupActions';
import { getDb } from './db';
import { nowIso } from './ids';
import { useSettings } from './settingsStore';

const KEY = 'backupFolder';

type Access = 'granted' | 'prompt' | 'denied';

/** The parts of the File System Access API used here (not all are in TypeScript's DOM types yet). */
interface DirHandle {
  readonly kind: 'directory';
  readonly name: string;
  queryPermission(d: { mode: 'readwrite' }): Promise<Access>;
  requestPermission(d: { mode: 'readwrite' }): Promise<Access>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<FileSystemFileHandle>;
  removeEntry(name: string): Promise<void>;
  keys(): AsyncIterable<string>;
}
type Picker = (o?: { id?: string; mode?: 'readwrite' }) => Promise<DirHandle>;

interface Stored {
  handle: DirHandle;
  auto: boolean;
  lastAutoAt?: IsoDate;
}

interface FolderState {
  /** False when the browser cannot save into a folder (Safari, Firefox, phones). */
  supported: boolean;
  loaded: boolean;
  /** Folder name, or null when none was chosen. */
  name: string | null;
  access: Access | null;
  auto: boolean;
  lastAutoAt: IsoDate | null;
  /** True after an automatic backup failed (the folder was moved or deleted…). */
  autoFailed: boolean;
  load(): Promise<void>;
  /** Asks for a folder (needs a tap). Returns false when the user cancelled. */
  choose(): Promise<boolean>;
  /** Asks the browser for access again (needs a tap). */
  allow(): Promise<boolean>;
  forget(): Promise<void>;
  setAuto(on: boolean): Promise<void>;
  /** Saves a backup file into the folder; asks for access when `ask` (a tap). */
  write(fileName: string, bytes: Uint8Array, ask: boolean): Promise<void>;
}

function picker(): Picker | null {
  if (typeof window === 'undefined' || !window.isSecureContext) return null;
  const p = (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;
  return typeof p === 'function' ? p.bind(window) : null;
}

let stored: Stored | null = null;

async function save(next: Stored | null) {
  stored = next;
  if (next) await setDeviceValue(getDb(), KEY, next);
  else await deleteDeviceValue(getDb(), KEY);
}

async function writeFile(dir: DirHandle, fileName: string, bytes: Uint8Array) {
  const file = await dir.getFileHandle(fileName, { create: true });
  const out = await file.createWritable();
  try {
    await out.write(bytes as Uint8Array<ArrayBuffer>);
  } finally {
    await out.close();
  }
}

export const useBackupFolder = create<FolderState>()((set, get) => ({
  supported: picker() !== null,
  loaded: false,
  name: null,
  access: null,
  auto: false,
  lastAutoAt: null,
  autoFailed: false,

  async load() {
    if (!get().supported) { set({ loaded: true }); return; }
    stored = (await getDeviceValue<Stored>(getDb(), KEY)) ?? null;
    let access: Access | null = null;
    if (stored) {
      try { access = await stored.handle.queryPermission({ mode: 'readwrite' }); } catch { access = 'prompt'; }
    }
    set({ loaded: true, name: stored?.handle.name ?? null, access, auto: stored?.auto ?? false, lastAutoAt: stored?.lastAutoAt ?? null });
  },

  async choose() {
    const pick = picker();
    if (!pick) return false;
    let handle: DirHandle;
    try {
      handle = await pick({ id: 'knitgrid-backups', mode: 'readwrite' });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
      throw e;
    }
    await save({ handle, auto: stored?.auto ?? false });
    set({ name: handle.name, access: 'granted', auto: stored!.auto, lastAutoAt: null, autoFailed: false });
    scheduleAutoBackup(0);
    return true;
  },

  async allow() {
    if (!stored) return false;
    const access = await stored.handle.requestPermission({ mode: 'readwrite' });
    set({ access, autoFailed: false });
    if (access === 'granted') scheduleAutoBackup(0);
    return access === 'granted';
  },

  async forget() {
    await save(null);
    set({ name: null, access: null, auto: false, lastAutoAt: null, autoFailed: false });
  },

  async setAuto(on) {
    if (!stored) return;
    await save({ ...stored, auto: on });
    set({ auto: on, autoFailed: false });
    if (on) scheduleAutoBackup(0);
  },

  async write(fileName, bytes, ask) {
    if (!stored) throw new Error('No backup folder');
    let access = await stored.handle.queryPermission({ mode: 'readwrite' });
    if (access !== 'granted' && ask) access = await stored.handle.requestPermission({ mode: 'readwrite' });
    set({ access });
    if (access !== 'granted') throw new DOMException('No access to the backup folder', 'NotAllowedError');
    await writeFile(stored.handle, fileName, bytes);
  },
}));

// ---------- Automatic backup ----------

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;

/** Writes an automatic backup now when one is due. */
export async function runAutoBackup(): Promise<void> {
  const folder = useBackupFolder.getState();
  const settings = useSettings.getState().settings;
  if (running || !stored || !folder.auto || !settings || !changedSinceBackup(settings)) return;
  running = true;
  try {
    if (await stored.handle.queryPermission({ mode: 'readwrite' }) !== 'granted') {
      useBackupFolder.setState({ access: 'prompt' });
      return;
    }
    // A change made while the backup is being written stays "not backed up".
    const startedAt = nowIso();
    const now = new Date();
    const backup = await makeBackup();
    await writeFile(stored.handle, autoBackupFileName(now), backup.bytes);
    await markBackedUp(startedAt);
    await save({ ...stored, lastAutoAt: startedAt });
    useBackupFolder.setState({ lastAutoAt: startedAt, autoFailed: false, access: 'granted' });
    const names: string[] = [];
    for await (const name of stored.handle.keys()) names.push(name);
    for (const name of autoBackupsToRemove(names)) await stored.handle.removeEntry(name).catch(() => undefined);
  } catch (e) {
    console.error(e);
    useBackupFolder.setState({ autoFailed: true });
  } finally {
    running = false;
  }
}

export function scheduleAutoBackup(delay = AUTO_BACKUP_QUIET_MS): void {
  if (!useBackupFolder.getState().supported) return;
  clearTimeout(timer);
  timer = setTimeout(() => { void runAutoBackup(); }, delay);
}

/** Start-up: load the folder, back up after every change (quietly), and when the page is hidden. */
export async function startBackupFolder(): Promise<void> {
  const folder = useBackupFolder.getState();
  if (!folder.supported) { useBackupFolder.setState({ loaded: true }); return; }
  await folder.load();
  useSettings.subscribe((s, prev) => {
    if (s.settings?.lastChangeAt !== prev.settings?.lastChangeAt) scheduleAutoBackup();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { clearTimeout(timer); void runAutoBackup(); }
  });
  scheduleAutoBackup(5_000);
}
