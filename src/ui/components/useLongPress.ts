import { useRef, type MouseEvent, type PointerEvent } from 'react';

const HOLD_MS = 500;
const SLOP_PX = 10;

/**
 * Tap → onTap; press and hold (or right-click) → onLong, and the tap that
 * follows the hold is ignored. Moving the finger (scrolling) cancels both.
 */
export function useLongPress(onTap: () => void, onLong: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const clear = () => { window.clearTimeout(timer.current); timer.current = undefined; };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = window.setTimeout(() => { fired.current = true; onLong(); }, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > SLOP_PX) clear();
    },
    onPointerUp: clear,
    onPointerCancel: () => { clear(); fired.current = true; },
    onPointerLeave: clear,
    onClick: () => { if (fired.current) { fired.current = false; return; } onTap(); },
    onContextMenu: (e: MouseEvent) => { e.preventDefault(); clear(); if (!fired.current) { fired.current = true; onLong(); } },
  };
}
