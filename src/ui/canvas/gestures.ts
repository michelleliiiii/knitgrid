// Pointer input for the chart canvas (plan §4.6, §7.3, ED-16).
// - One pointer (finger, pen, left mouse button): the active tool.
// - Two fingers: always pan and pinch-zoom; a tool action in progress is
//   cancelled, not committed (plan §7.4). After a pinch, nothing happens until
//   every finger has lifted, so the last finger never paints by accident.
// - Mouse: wheel pans, Ctrl/Cmd + wheel zooms; middle button or Space + drag pans.

import { pan, zoomAt, type Viewport } from '../../core/view/viewport';

export interface ToolHandlers {
  start(x: number, y: number): void;
  move(x: number, y: number): void;
  end(x: number, y: number): void;
  cancel(): void;
}

export interface GestureOptions {
  getViewport(): Viewport;
  setViewport(v: Viewport): void;
  tool: ToolHandlers;
  /** True while Space is held (desktop pan). */
  spaceDown(): boolean;
}

type Mode = 'idle' | 'tool' | 'pinch' | 'mousePan' | 'ignore';

export function attachGestures(el: HTMLElement, o: GestureOptions): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  let mode: Mode = 'idle';
  let pinchStart: { v: Viewport; mid: { x: number; y: number }; dist: number } | null = null;
  let last: { x: number; y: number } | null = null;

  const local = (e: PointerEvent | WheelEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const twoPoints = () => {
    const [a, b] = [...pointers.values()];
    return {
      mid: { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 },
      dist: Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y)),
    };
  };

  /**
   * Forget every touch. iOS sometimes never reports a lifted finger (an edge
   * swipe, a notification, switching apps mid-touch); without this the canvas
   * would wait for that finger forever and ignore all later touches.
   */
  const reset = () => {
    if (mode === 'tool') o.tool.cancel();
    pointers.clear();
    mode = 'idle';
    pinchStart = null;
    last = null;
  };

  const down = (e: PointerEvent) => {
    e.preventDefault();
    // The first finger of a new touch while old ones are still "down": they were lost.
    if (e.pointerType !== 'mouse' && e.isPrimary && pointers.size > 0) reset();
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (e.pointerType === 'mouse') {
      if (e.button === 1 || (e.button === 0 && o.spaceDown())) { mode = 'mousePan'; last = p; return; }
      if (e.button !== 0) return;
    }
    if (pointers.size === 1 && mode === 'idle') {
      mode = 'tool';
      o.tool.start(p.x, p.y);
    } else if (pointers.size === 2) {
      if (mode === 'tool') o.tool.cancel();
      mode = 'pinch';
      const t = twoPoints();
      pinchStart = { v: o.getViewport(), mid: t.mid, dist: t.dist };
    } else if (pointers.size > 2) {
      mode = 'ignore';
    }
  };

  const move = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (mode === 'tool') o.tool.move(p.x, p.y);
    else if (mode === 'mousePan' && last) { o.setViewport(pan(o.getViewport(), p.x - last.x, p.y - last.y)); last = p; }
    else if (mode === 'pinch' && pinchStart && pointers.size === 2) {
      const t = twoPoints();
      const moved = pan(pinchStart.v, t.mid.x - pinchStart.mid.x, t.mid.y - pinchStart.mid.y);
      o.setViewport(zoomAt(moved, t.dist / pinchStart.dist, t.mid.x, t.mid.y));
    }
  };

  const up = (e: PointerEvent, cancelled: boolean) => {
    if (!pointers.has(e.pointerId)) return;
    const p = local(e);
    pointers.delete(e.pointerId);
    if (mode === 'tool') {
      if (cancelled) o.tool.cancel(); else o.tool.end(p.x, p.y);
      mode = 'idle';
    } else if (mode === 'pinch' || mode === 'ignore') {
      mode = pointers.size === 0 ? 'idle' : 'ignore';
      pinchStart = null;
    } else if (mode === 'mousePan') {
      mode = 'idle';
      last = null;
    }
  };

  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = local(e);
    if (e.ctrlKey || e.metaKey) {
      o.setViewport(zoomAt(o.getViewport(), Math.exp(-e.deltaY * 0.0025), p.x, p.y));
    } else {
      o.setViewport(pan(o.getViewport(), -e.deltaX, -e.deltaY));
    }
  };

  // iOS Safari page-zoom gestures: never let them through (plan §4.6).
  const stopGesture = (e: Event) => e.preventDefault();
  const onUp = (e: PointerEvent) => up(e, false);
  const onCancel = (e: PointerEvent) => up(e, true);
  const onHidden = () => { if (document.visibilityState === 'hidden') reset(); };

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onCancel);
  el.addEventListener('lostpointercapture', onCancel); // no-op after a normal lift
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', onHidden);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('gesturestart', stopGesture);
  el.addEventListener('gesturechange', stopGesture);
  el.addEventListener('contextmenu', stopGesture);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onCancel);
    el.removeEventListener('lostpointercapture', onCancel);
    window.removeEventListener('blur', reset);
    document.removeEventListener('visibilitychange', onHidden);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('gesturestart', stopGesture);
    el.removeEventListener('gesturechange', stopGesture);
    el.removeEventListener('contextmenu', stopGesture);
  };
}
