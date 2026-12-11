import { Fragment, useId, useState } from 'react';
import { sanitizeVeitCode, veitCodeSeparatorsAfter, type VeitCodeCharset } from './veitFormLogic.js';

export type VeitCodeInputProps = {
  value: string;
  onChange: (value: string) => void;
  /** Wenn alle Stellen eingegeben sind (auch nach Einfügen oder Auto-Fill). */
  onComplete?: (value: string) => void;
  /** Stellen des Codes (Inhalt: so lang, wie der Dienst ihn ausgibt; Standard 6). */
  length?: number;
  /**
   * `numeric` (Standard): nur Ziffern, Zifferntastatur. `alphanumeric`: Ziffern und Buchstaben A–Z (großgeschrieben),
   * z. B. Kopplungs- oder Gutscheincodes.
   */
  charset?: VeitCodeCharset;
  /** Trennstrich nach so vielen Stellen (z. B. 3 → „123 – 456“). */
  groupAfter?: number;
  /** Zugänglicher Name des Felds; der sichtbare Hinweis steht meist darüber im Formular. */
  label: string;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Code wurde abgelehnt: rote Kästchen, `aria-invalid`. */
  invalid?: boolean;
  name?: string;
  id?: string;
  className?: string;
};

/**
 * Einmal-Code in Kästchen (Ziffern oder mit `charset="alphanumeric"` Buchstaben und Ziffern). Ein echtes
 * `<input autocomplete="one-time-code">` liegt über den
 * Kästchen, damit Einfügen, SMS-/Mail-Auto-Fill und Screenreader wie bei einem normalen Feld funktionieren. Die
 * Kästchen teilen sich die Breite (höchstens 48 px) und brechen nie um.
 */
export function VeitCodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  charset = 'numeric',
  groupAfter,
  label,
  autoFocus,
  disabled = false,
  invalid = false,
  name,
  id,
  className = '',
}: VeitCodeInputProps) {
  const autoId = useId();
  const [focused, setFocused] = useState(false);
  const code = sanitizeVeitCode(value, length, charset);
  const separators = veitCodeSeparatorsAfter(length, groupAfter);
  const active = Math.min(code.length, length - 1);

  return (
    <div className={`relative flex w-full min-w-0 items-center gap-2 ${className}`.trim()}>
      {Array.from({ length }, (_, i) => {
        const isActive = focused && i === active;
        return (
          <Fragment key={i}>
            <span
              aria-hidden
              className={`flex h-13 min-w-0 max-w-12 flex-1 items-center justify-center rounded-lg border bg-background text-2xl font-semibold tabular-nums text-foreground transition ${
                invalid
                  ? 'border-destructive'
                  : isActive
                    ? 'border-ring ring-2 ring-ring/25'
                    : 'border-border'
              } ${disabled ? 'opacity-50' : ''}`.trim()}
            >
              {code[i] ?? ''}
            </span>
            {separators.includes(i) ? <span aria-hidden className="h-0.5 w-2 shrink-0 rounded-full bg-border" /> : null}
          </Fragment>
        );
      })}
      <input
        id={id ?? autoId}
        name={name}
        type="text"
        inputMode={charset === 'numeric' ? 'numeric' : 'text'}
        autoComplete="one-time-code"
        autoCapitalize={charset === 'numeric' ? undefined : 'characters'}
        autoCorrect="off"
        pattern={charset === 'numeric' ? `\\d{${length}}` : `[0-9A-Za-z]{${length}}`}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || undefined}
        spellCheck={false}
        value={code}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          const next = sanitizeVeitCode(event.target.value, length, charset);
          onChange(next);
          if (next.length === length && next !== code) onComplete?.(next);
        }}
        onSelect={(event) => {
          // Cursor immer ans Ende: die Kästchen zeigen keine Auswahl mitten im Code.
          const el = event.currentTarget;
          const end = el.value.length;
          if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end);
        }}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 outline-none disabled:cursor-not-allowed"
      />
    </div>
  );
}
