// Autosave plumbing (plan §4.8, KNT-15).
// - schedule(key, save, delay): debounced per key; a newer save for the same
//   key replaces the waiting one (charts 500 ms, project progress 300 ms).
// - flush(): runs every waiting save now; call it when the page is hidden.
// - Saves for one key never overlap: a save scheduled while another is running
//   waits for it, then runs with the latest data.
// - A failed save is kept and retried on the next flush or schedule, and the
//   status turns to 'error' so the UI can show a visible warning.

export type SaveStatus = 'saved' | 'saving' | 'error';
export type SaveFn = () => Promise<void>;

export const CHART_SAVE_DELAY_MS = 500;
export const PROGRESS_SAVE_DELAY_MS = 300;

interface Timers {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

interface Slot {
  save: SaveFn | null; // waiting save (latest data)
  timer: unknown;
  running: Promise<void> | null;
  failed: boolean;
}

export class Autosaver {
  private readonly slots = new Map<string, Slot>();
  private readonly listeners = new Set<(status: SaveStatus, error?: unknown) => void>();
  private lastError: unknown = undefined;
  status: SaveStatus = 'saved';

  constructor(private readonly timers: Timers = {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
  }) {}

  subscribe(listener: (status: SaveStatus, error?: unknown) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** True while any save is waiting or running. */
  get pending(): boolean {
    for (const s of this.slots.values()) if (s.save || s.running) return true;
    return false;
  }

  schedule(key: string, save: SaveFn, delayMs: number): void {
    const slot = this.slot(key);
    slot.save = save;
    if (slot.timer !== null) this.timers.clearTimeout(slot.timer);
    slot.timer = this.timers.setTimeout(() => {
      slot.timer = null;
      void this.run(key);
    }, delayMs);
    this.update();
  }

  /** Runs all waiting saves immediately and resolves when every save has finished. */
  async flush(): Promise<void> {
    const runs: Promise<void>[] = [];
    for (const [key, slot] of this.slots) {
      if (slot.timer !== null) { this.timers.clearTimeout(slot.timer); slot.timer = null; }
      runs.push(this.run(key));
    }
    await Promise.all(runs);
  }

  private slot(key: string): Slot {
    let s = this.slots.get(key);
    if (!s) { s = { save: null, timer: null, running: null, failed: false }; this.slots.set(key, s); }
    return s;
  }

  private async run(key: string): Promise<void> {
    const slot = this.slot(key);
    if (slot.running) {
      await slot.running; // the newest data is still waiting in slot.save
      if (slot.running) return slot.running;
    }
    const save = slot.save;
    if (!save) return;
    slot.save = null;
    slot.running = (async () => {
      try {
        await save();
        slot.failed = false;
      } catch (error) {
        slot.failed = true;
        this.lastError = error;
        if (!slot.save) slot.save = save; // keep it for a retry unless newer data arrived
      } finally {
        slot.running = null;
      }
    })();
    this.update();
    await slot.running;
    this.update();
    // Data that arrived while saving is saved right away, unless its timer is still waiting.
    if (slot.save && slot.timer === null && !slot.failed) await this.run(key);
  }

  private update() {
    let status: SaveStatus = 'saved';
    for (const s of this.slots.values()) {
      if (s.failed) { status = 'error'; break; }
      if (s.save || s.running) status = 'saving';
    }
    if (status === this.status) return;
    this.status = status;
    const error = status === 'error' ? this.lastError : undefined;
    for (const l of this.listeners) l(status, error);
  }
}

/**
 * Flushes the autosaver when the page is hidden or unloaded (plan §4.8), which
 * is the last reliable moment on iOS before the app may be suspended.
 */
export function flushOnPageHide(
  saver: Autosaver,
  doc: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'> = document,
  win: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  const onVisibility = () => { if (doc.visibilityState === 'hidden') void saver.flush(); };
  const onPageHide = () => { void saver.flush(); };
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', onPageHide);
  return () => {
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', onPageHide);
  };
}
