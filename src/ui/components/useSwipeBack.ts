import { useEffect, useRef } from 'react';
import { isStandalone } from '../app/display';

const START_PX = 12;
/** Safari's own edge swipe (history back) starts here; leave it to the browser. */
const BROWSER_EDGE_PX = 24;
const DONE_MS = 160;

/**
 * Owner 2026-12-11: sliding the list from left to right goes back one folder.
 * One finger, mostly sideways; the list follows the finger and slides away when
 * let go far or fast enough, otherwise it springs back. Vertical scrolling is
 * untouched (touch-action: pan-y). In a browser tab a swipe that starts at the
 * very left edge is left to the browser, which goes back in the history too.
 * Returns the ref for the element that moves.
 */
export function useSwipeBack<T extends HTMLElement>(enabled: boolean, onBack: () => void) {
  const ref = useRef<T>(null);
  const back = useRef(onBack);
  useEffect(() => { back.current = onBack; });

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const edge = isStandalone() ? 0 : BROWSER_EDGE_PX;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start: { id: number; x: number; y: number; t: number } | null = null;
    let active = false;
    let blockClick = false;
    let timer: number | undefined;

    const show = (x: number) => {
      el.style.transform = x ? `translateX(${x}px)` : '';
      el.style.opacity = x ? String(1 - Math.min(0.6, x / Math.max(1, el.clientWidth))) : '';
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !e.isPrimary || e.clientX < edge) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
      active = false;
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!active) {
        if (Math.abs(dy) > START_PX && Math.abs(dy) >= Math.abs(dx)) { start = null; return; }
        if (dx < START_PX || dx < 1.5 * Math.abs(dy)) return;
        active = true;
        el.style.transition = 'none';
      }
      show(Math.max(0, dx));
    };
    const end = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const s = start;
      start = null;
      if (!active) return;
      active = false;
      // The finger lifted on a row: that is not a tap.
      blockClick = true;
      window.setTimeout(() => { blockClick = false; }, 400);
      const dx = e.clientX - s.x;
      const speed = dx / Math.max(1, e.timeStamp - s.t);
      const go = e.type === 'pointerup' && (dx > el.clientWidth * 0.3 || (dx > 40 && speed > 0.5));
      el.style.transition = reduced ? 'none' : `transform ${DONE_MS}ms ease-out, opacity ${DONE_MS}ms ease-out`;
      if (!go) { show(0); return; }
      show(el.clientWidth);
      timer = window.setTimeout(() => {
        el.style.transition = 'none';
        show(0);
        back.current();
      }, reduced ? 0 : DONE_MS);
    };
    const click = (e: MouseEvent) => {
      if (!blockClick) return;
      e.preventDefault();
      e.stopPropagation();
    };

    el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', click, true);
    return () => {
      window.clearTimeout(timer);
      el.style.touchAction = '';
      el.style.transition = '';
      show(0);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.removeEventListener('click', click, true);
    };
  }, [enabled]);

  return ref;
}
