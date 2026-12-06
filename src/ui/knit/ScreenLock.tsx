import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LockIcon } from '../design/toolIcons';

/** How long the unlock control must be held (KNT-11: "about one second"). */
export const HOLD_MS = 1000;

/**
 * KNT-11 screen lock: a see-through layer over the whole tracker that swallows
 * every tap, drag and pinch, so a knitter's hand or the yarn cannot change the
 * row. Only pressing and holding the unlock pill for HOLD_MS unlocks; letting
 * go early does nothing. Keyboard: hold Space or Enter on the pill.
 */
export function ScreenLock({ onUnlock }: { onUnlock: () => void }) {
  const { t } = useTranslation('knit');
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const unlockRef = useRef(onUnlock);
  useEffect(() => { unlockRef.current = onUnlock; }, [onUnlock]);

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const start = () => {
    if (timer.current !== null) return;
    setHolding(true);
    timer.current = window.setTimeout(() => { timer.current = null; setHolding(false); unlockRef.current(); }, HOLD_MS);
  };
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  const swallow = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); };

  return (
    <div className="kg-lock" role="dialog" aria-modal="true" aria-label={t('tracker.locked')}
      onPointerDown={swallow} onClick={swallow} onContextMenu={swallow} onWheel={(e) => e.stopPropagation()}>
      <button type="button" className={`kg-lock__pill${holding ? ' kg-lock__pill--holding' : ''}`}
        style={{ '--kg-hold-ms': `${HOLD_MS}ms` } as React.CSSProperties}
        onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); start(); }}
        onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } }}
        onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }}
        onBlur={stop} onClick={swallow} onContextMenu={swallow} autoFocus>
        <span className="kg-lock__fill" aria-hidden="true" />
        <LockIcon size={20} />
        <span>{t('tracker.holdToUnlock')}</span>
      </button>
    </div>
  );
}
