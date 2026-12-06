import { useId, type ReactNode } from 'react';
import { isHexColor, normalizeHex } from '../../core/model/color';

interface FieldProps {
  label: string;
  hint?: string | undefined;
  error?: string | null | undefined;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}

/** Label + control + optional hint and error message. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`kg-field${error ? ' kg-field--error' : ''}`}>
      <label className="kg-field__label" htmlFor={id}>{label}</label>
      {children(id, describedBy)}
      {hint && <p id={hintId} className="kg-field__hint">{hint}</p>}
      {error && <p id={errorId} className="kg-field__error" role="alert">{error}</p>}
    </div>
  );
}

interface TextProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string | undefined;
  error?: string | null | undefined;
  placeholder?: string | undefined;
  multiline?: boolean | undefined;
  maxLength?: number | undefined;
  inputMode?: 'text' | 'decimal' | undefined;
  autoFocus?: boolean | undefined;
  /** Text shown after the box, e.g. "mm". */
  suffix?: string | undefined;
  /** Cleans typed or pasted text before it is stored (e.g. removes letters). */
  normalize?: ((text: string) => string) | undefined;
}

export function TextField({ label, value, onChange, hint, error, placeholder, multiline, maxLength, inputMode, autoFocus, suffix, normalize }: TextProps) {
  const change = (text: string) => onChange(normalize ? normalize(text) : text);
  return (
    <Field label={label} hint={hint} error={error ?? null}>
      {(id, describedBy) => multiline ? (
        <textarea
          id={id} className="kg-input kg-input--multiline" value={value} placeholder={placeholder}
          maxLength={maxLength ?? 2000} rows={3} autoFocus={autoFocus} aria-describedby={describedBy} aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <div className="kg-input-wrap">
          <input
            id={id} className="kg-input" type="text" value={value} placeholder={placeholder} maxLength={maxLength ?? 200}
            inputMode={inputMode} autoComplete="off" autoFocus={autoFocus}
            aria-describedby={describedBy} aria-invalid={!!error}
            onChange={(e) => change(e.target.value)}
          />
          {suffix && <span className="kg-input-suffix" aria-hidden="true">{suffix}</span>}
        </div>
      )}
    </Field>
  );
}

/** Parses "22", "21.5" or "21,5"; returns null for anything else. */
export function parseDecimal(text: string): number | null {
  const s = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  hint?: string | undefined;
}

export function SelectField<T extends string>({ label, value, options, onChange, hint }: SelectProps<T>) {
  return (
    <Field label={label} hint={hint}>
      {(id, describedBy) => (
        <select id={id} className="kg-input kg-select" value={value} aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

interface ColorProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  error?: string | null | undefined;
  pickLabel: string;
}

/** Native color picker plus a hex text box (LIB-01: "color picker and hex input"). */
export function ColorField({ label, value, onChange, error, pickLabel }: ColorProps) {
  const valid = isHexColor(value);
  return (
    <Field label={label} error={error ?? null}>
      {(id, describedBy) => (
        <div className="kg-color">
          <input
            type="color" className="kg-color__picker" aria-label={pickLabel}
            value={valid ? value.toLowerCase() : '#000000'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
          />
          <input
            id={id} className="kg-input kg-color__hex" type="text" value={value} maxLength={7}
            autoComplete="off" autoCapitalize="characters" spellCheck={false}
            aria-describedby={describedBy} aria-invalid={!!error}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => { try { onChange(normalizeHex(value)); } catch { /* keep text; error shows */ } }}
          />
        </div>
      )}
    </Field>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  hideLabel?: boolean | undefined;
}

export function Segmented<T extends string>({ label, value, options, onChange, hideLabel }: SegmentedProps<T>) {
  return (
    <div className="kg-field">
      {!hideLabel && <span className="kg-field__label">{label}</span>}
      <div className="kg-segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value} type="button" role="radio" aria-checked={o.value === value}
            className="kg-segmented__item" onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string | undefined;
}

/** On/off switch built on a native checkbox (keyboard and screen-reader friendly). */
export function Toggle({ label, checked, onChange, hint }: ToggleProps) {
  const id = useId();
  return (
    <div className="kg-field">
      <label className="kg-toggle" htmlFor={id}>
        <span className="kg-toggle__label">{label}</span>
        <input id={id} type="checkbox" role="switch" className="kg-toggle__input" checked={checked}
          onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined} />
      </label>
      {hint && <p id={`${id}-hint`} className="kg-field__hint">{hint}</p>}
    </div>
  );
}
