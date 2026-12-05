import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Autosaver, flushOnPageHide, type SaveStatus } from '../../src/state/autosave';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function recorder() {
  const saved: string[] = [];
  const make = (label: string, fail = false, ms = 0) => async () => {
    if (ms) await new Promise((r) => setTimeout(r, ms));
    if (fail) throw new Error(`fail ${label}`);
    saved.push(label);
  };
  return { saved, make };
}

describe('Autosaver (plan §4.8)', () => {
  it('debounces: only the latest save for a key runs, after the delay', async () => {
    const a = new Autosaver();
    const { saved, make } = recorder();
    a.schedule('chart', make('v1'), 500);
    await vi.advanceTimersByTimeAsync(300);
    a.schedule('chart', make('v2'), 500);
    await vi.advanceTimersByTimeAsync(499);
    expect(saved).toEqual([]);
    expect(a.status).toBe('saving');
    await vi.advanceTimersByTimeAsync(1);
    expect(saved).toEqual(['v2']);
    expect(a.status).toBe('saved');
  });

  it('keys are independent', async () => {
    const a = new Autosaver();
    const { saved, make } = recorder();
    a.schedule('chart', make('chart'), 500);
    a.schedule('project', make('project'), 300);
    await vi.advanceTimersByTimeAsync(500);
    expect(saved).toEqual(['project', 'chart']);
  });

  it('flush runs waiting saves immediately (page hidden)', async () => {
    const a = new Autosaver();
    const { saved, make } = recorder();
    a.schedule('chart', make('v1'), 500);
    await a.flush();
    expect(saved).toEqual(['v1']);
    expect(a.pending).toBe(false);
  });

  it('never overlaps saves for one key; data changed during a save is saved next', async () => {
    const a = new Autosaver();
    const { saved, make } = recorder();
    a.schedule('chart', make('slow', false, 100), 0);
    await vi.advanceTimersByTimeAsync(10); // slow save is running
    a.schedule('chart', make('newer'), 0);
    await vi.advanceTimersByTimeAsync(10);
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(saved).toEqual(['slow', 'newer']);
  });

  it('a failed save shows an error and is retried on flush', async () => {
    const a = new Autosaver();
    const statuses: SaveStatus[] = [];
    a.subscribe((s) => statuses.push(s));
    let fail = true;
    let saves = 0;
    a.schedule('chart', async () => { saves++; if (fail) throw new Error('quota'); }, 500);
    await vi.advanceTimersByTimeAsync(500);
    expect(a.status).toBe('error');
    fail = false;
    await a.flush();
    expect(saves).toBe(2);
    expect(a.status).toBe('saved');
    // The warning stays up during the retry and clears only once a save succeeds.
    expect(statuses).toEqual(['saving', 'error', 'saved']);
  });

  it('newer data replaces a failed save', async () => {
    const a = new Autosaver();
    const { saved, make } = recorder();
    a.schedule('chart', make('bad', true), 0);
    await vi.advanceTimersByTimeAsync(0);
    expect(a.status).toBe('error');
    a.schedule('chart', make('good'), 0);
    await vi.advanceTimersByTimeAsync(0);
    expect(saved).toEqual(['good']);
    expect(a.status).toBe('saved');
  });
});

describe('flushOnPageHide', () => {
  it('flushes on visibilitychange to hidden and on pagehide', async () => {
    const a = new Autosaver();
    const flush = vi.spyOn(a, 'flush').mockResolvedValue();
    const doc = new EventTarget() as EventTarget & { visibilityState: DocumentVisibilityState };
    doc.visibilityState = 'visible';
    const win = new EventTarget();
    const stop = flushOnPageHide(a, doc as never, win as never);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(flush).not.toHaveBeenCalled();
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('pagehide'));
    expect(flush).toHaveBeenCalledTimes(2);
    stop();
    win.dispatchEvent(new Event('pagehide'));
    expect(flush).toHaveBeenCalledTimes(2);
  });
});
