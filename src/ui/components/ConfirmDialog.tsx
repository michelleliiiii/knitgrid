import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  open: boolean;
  title: string;
  children?: ReactNode | undefined;
  confirmLabel: string;
  cancelLabel?: string | undefined;
  /** Destructive actions get the danger style (plan §7.4: always confirm). */
  danger?: boolean | undefined;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel, danger, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Never leave an invisible modal dialog in front of the page: a dialog that
  // is removed while open would otherwise keep blocking every tap.
  useEffect(() => () => { if (ref.current?.open) ref.current.close(); }, []);

  return (
    <dialog ref={ref} className="kg-confirm" onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      {open && (
        <div className="kg-confirm__box" role="alertdialog" aria-label={title}>
          <h2 className="kg-confirm__title">{title}</h2>
          {children && <div className="kg-confirm__text">{children}</div>}
          <div className="kg-confirm__actions">
            <button type="button" className="kg-btn" onClick={onCancel} autoFocus>{cancelLabel ?? t('action.cancel')}</button>
            <button type="button" className={`kg-btn ${danger ? 'kg-btn--danger' : 'kg-btn--primary'}`} onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
