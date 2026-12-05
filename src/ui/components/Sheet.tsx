import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  /** When given, the sheet is a form with a primary Save button in the header. */
  onSubmit?: () => void | undefined;
  submitLabel?: string | undefined;
  submitDisabled?: boolean | undefined;
  children: ReactNode;
  footer?: ReactNode | undefined;
}

/**
 * Modal sheet: full screen on phones, a centered panel on wide screens.
 * Built on <dialog> for focus handling and the Escape key.
 */
export function Sheet({ open, title, onClose, onSubmit, submitLabel, submitDisabled, children, footer }: Props) {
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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!submitDisabled) onSubmit?.();
  };

  return (
    <dialog
      ref={ref}
      className="kg-sheet"
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
    >
      {open && (
        <form className="kg-sheet__form" onSubmit={submit} noValidate>
          <header className="kg-sheet__header">
            <button type="button" className="kg-btn kg-btn--plain" onClick={onClose}>
              {onSubmit ? t('action.cancel') : t('action.close')}
            </button>
            <h2 className="kg-sheet__title">{title}</h2>
            {onSubmit ? (
              <button type="submit" className="kg-btn kg-btn--primary" disabled={submitDisabled}>
                {submitLabel ?? t('action.save')}
              </button>
            ) : <span className="kg-sheet__spacer" />}
          </header>
          <div className="kg-sheet__body">{children}</div>
          {footer && <footer className="kg-sheet__footer">{footer}</footer>}
        </form>
      )}
    </dialog>
  );
}
