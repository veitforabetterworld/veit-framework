import { useEffect, useId, useState } from 'react';
import { VeitRange } from './VeitRange.js';
import { useVeitWidthAtLeast } from './useVeitWidthAtLeast.js';
import {
  clampVeitNumber,
  formatVeitNumber,
  parseVeitNumber,
  resolveVeitNumberFieldLayout,
  VEIT_NUMBER_FIELD_INLINE_FROM_PX,
} from './veitFormLogic.js';

export type VeitNumberFieldChange = {
  /** `range` beim Ziehen am Regler, `input` beim Tippen. */
  source: 'range' | 'input';
  /** Durchgereicht aus den Props, z. B. um Regler-Schritte im Rückgängig-Verlauf zusammenzufassen. */
  coalesceKey?: string;
};

export type VeitNumberFieldProps = {
  label: string;
  /** Hinweis unter dem Feld (nicht nur als Tooltip). */
  hint?: string;
  value: number;
  onChange: (value: number, change: VeitNumberFieldChange) => void;
  /** Bereich des Reglers. */
  min: number;
  max: number;
  step: number;
  /** Grenzen des Zahlenfelds; Standard wie der Regler. */
  hardMin?: number;
  hardMax?: number;
  unit?: string;
  /** Nachkommastellen in der Anzeige (Standard 2). */
  digits?: number;
  integer?: boolean;
  disabled?: boolean;
  /** `field`: Zahl + Einheit + Regler; `simple`: nur Regler mit Wert in Worten (`valueText`). */
  variant?: 'field' | 'simple';
  /**
   * `stacked`: Label und Zahl, Regler darunter; `inline`: Label | Regler | Zahl; `auto` (Standard): `inline` ab 420 px
   * Breite des eigenen Containers, sonst `stacked`.
   */
  layout?: 'stacked' | 'inline' | 'auto';
  /** Wert in Worten rechts neben dem Label (`simple`), z. B. „deutlich“ oder „18 cm“. */
  valueText?: (value: number) => string;
  coalesceKey?: string;
  /** Dezimalkomma je Sprache; Standard die Sprache des Dokuments. */
  locale?: string;
  className?: string;
};

function documentLocale(): string {
  return (typeof document !== 'undefined' && document.documentElement.lang) || 'de';
}

/**
 * Zahl mit Regler. Der Regler deckt den üblichen Bereich (`min`–`max`), das Zahlenfeld alles zwischen `hardMin` und
 * `hardMax`. Eine gültige Eingabe wird sofort übernommen, beim Verlassen zeigt das Feld wieder den Wert.
 */
export function VeitNumberField({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step,
  hardMin = min,
  hardMax = max,
  unit,
  digits = 2,
  integer = false,
  disabled = false,
  variant = 'field',
  layout = 'auto',
  valueText,
  coalesceKey,
  locale,
  className = '',
}: VeitNumberFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const lang = locale ?? documentLocale();
  const shown = (v: number) => formatVeitNumber(v, lang, integer ? 0 : digits);
  const [text, setText] = useState(() => shown(value));
  // Gemessen wird das Feld selbst (es nimmt die Breite seines Containers ein).
  const { ref: rootRef, atLeast: inlineFits } = useVeitWidthAtLeast(VEIT_NUMBER_FIELD_INLINE_FROM_PX);

  // Fremde Änderungen (Regler, Laden, Rückgängig) übernehmen, ohne die laufende Eingabe zu stören.
  useEffect(() => {
    setText((current) => {
      const parsed = parseVeitNumber(current);
      return parsed != null && Number(parsed.toFixed(digits)) === Number(value.toFixed(digits)) ? current : shown(value);
    });
  }, [value, digits, lang, integer]);

  const fromRange = (next: number) =>
    onChange(clampVeitNumber(next, hardMin, hardMax, integer), { source: 'range', coalesceKey });

  const range = (
    <VeitRange
      id={variant === 'simple' ? id : undefined}
      aria-label={variant === 'simple' ? undefined : label}
      aria-describedby={hint ? hintId : undefined}
      aria-valuetext={valueText ? valueText(value) : undefined}
      value={Math.min(max, Math.max(min, value))}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      className="min-w-0 flex-1"
      onValueChange={fromRange}
    />
  );
  const hintNode = hint ? (
    <p id={hintId} className="m-0 text-xs text-muted-foreground">
      {hint}
    </p>
  ) : null;

  if (variant === 'simple') {
    return (
      <div ref={rootRef} className={`flex flex-col gap-2 ${className}`.trim()}>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-base font-medium text-foreground">
            {label}
          </label>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground" aria-hidden>
            {valueText ? valueText(value) : `${shown(value)}${unit ? ` ${unit}` : ''}`}
          </span>
        </div>
        {range}
        {hintNode}
      </div>
    );
  }

  const commit = (raw: string) => {
    setText(raw);
    const parsed = parseVeitNumber(raw);
    if (parsed == null) return;
    const next = clampVeitNumber(parsed, hardMin, hardMax, integer);
    if (next !== value) onChange(next, { source: 'input', coalesceKey });
  };

  const numberInput = (
    <span className="flex shrink-0 items-center gap-1">
      <input
        id={id}
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        autoComplete="off"
        className="input h-9 w-20 px-2 text-right text-sm tabular-nums pointer-coarse:h-11"
        value={text}
        disabled={disabled}
        aria-describedby={hint ? hintId : undefined}
        onChange={(e) => commit(e.target.value)}
        onBlur={() => setText(shown(value))}
      />
      {unit ? <span className="w-6 text-xs text-muted-foreground">{unit}</span> : null}
    </span>
  );
  const labelNode = (
    <label htmlFor={id} className="min-w-0 text-sm font-medium text-foreground">
      {label}
    </label>
  );

  if (resolveVeitNumberFieldLayout(layout, inlineFits) === 'inline') {
    return (
      <div ref={rootRef} className={`flex flex-col gap-1 ${className}`.trim()}>
        <div className="flex items-center gap-3">
          <span className="w-1/3 min-w-0 shrink-0">{labelNode}</span>
          {range}
          {numberInput}
        </div>
        {hintNode}
      </div>
    );
  }
  return (
    <div ref={rootRef} className={`flex flex-col gap-1.5 ${className}`.trim()}>
      <div className="flex items-center justify-between gap-3">
        {labelNode}
        {numberInput}
      </div>
      {range}
      {hintNode}
    </div>
  );
}
