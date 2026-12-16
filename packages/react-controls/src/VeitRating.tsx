import { Star } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';

import {
  VEIT_RATING_MAX,
  veitRatingFill,
  veitRatingKeyStep,
  veitRatingStarLabel,
  veitRatingSummary,
  veitRatingTextsFor,
  veitRatingToggle,
  type VeitRatingFill,
  type VeitRatingTexts,
} from './veitRatingLogic.js';

const STARS = Array.from({ length: VEIT_RATING_MAX }, (_, i) => i + 1);

const ICON = { sm: 'size-3.5', md: 'size-4.5' } as const;

const FILL_WIDTH: Record<VeitRatingFill, string> = {
  0: 'w-0',
  0.25: 'w-1/4',
  0.5: 'w-1/2',
  0.75: 'w-3/4',
  1: 'w-full',
};

export type VeitRatingProps = {
  /** Durchschnitt 0 … 5; `null` = noch keine Bewertung. */
  value: number | null;
  /** Anzahl der Bewertungen; `0` zeigt den Leertext. Weglassen, wenn keine Anzahl gezeigt werden soll. */
  count?: number;
  size?: 'sm' | 'md';
  /** Text ohne Bewertungen (Standard aus `texts.empty`). */
  emptyLabel?: string;
  locale?: string;
  texts?: Partial<VeitRatingTexts>;
  className?: string;
};

/** Ein Stern mit Teilfüllung (Viertel). */
function RatingStar({ fill, size }: { fill: VeitRatingFill; size: 'sm' | 'md' }) {
  return (
    <span className="relative inline-flex shrink-0">
      <Star className={`${ICON[size]} opacity-35`} />
      {fill > 0 && (
        <span className={`absolute inset-y-0 left-0 overflow-hidden ${FILL_WIDTH[fill]}`}>
          <Star className={`${ICON[size]} max-w-none fill-current`} />
        </span>
      )}
    </span>
  );
}

/**
 * Durchschnitt als Sterne mit Teilfüllung, Zahl und Anzahl (`role="img"`, Name aus `texts`). Ohne Bewertungen der
 * Leertext.
 */
export function VeitRating({ value, count, size = 'sm', emptyLabel, locale, texts, className = '' }: VeitRatingProps) {
  const t = { ...veitRatingTextsFor(locale), ...texts };
  if (value === null || count === 0) {
    return <span className={`text-xs text-muted-foreground ${className}`.trim()}>{emptyLabel ?? t.empty}</span>;
  }
  const formatted = new Intl.NumberFormat(locale ?? 'de', { maximumFractionDigits: 1 }).format(value);
  const label = veitRatingSummary(t, formatted, count);
  return (
    <span role="img" aria-label={label} title={label} className={`inline-flex items-center gap-1.5 ${className}`.trim()}>
      <span className="inline-flex items-center gap-0.5 text-primary" aria-hidden>
        {STARS.map((n) => (
          <RatingStar key={n} fill={veitRatingFill(value, n)} size={size} />
        ))}
      </span>
      <span className="text-xs tabular-nums text-muted-foreground" aria-hidden>
        {count === undefined ? formatted : `${formatted} · ${count}`}
      </span>
    </span>
  );
}

export type VeitRatingInputProps = {
  /** Eigene Bewertung 1 … 5 oder `null`. */
  value: number | null;
  /** Neue Bewertung; `null`, wenn derselbe Stern noch einmal angetippt oder Entf gedrückt wurde. */
  onChange: (value: number | null) => void;
  disabled?: boolean;
  /** Name eines Sterns, wenn er von `texts.starOne`/`starMany` abweichen soll (z. B. „3 – gut“). */
  labelFor?: (stars: number) => string;
  /** Name der Gruppe (Standard `texts.group`). */
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitRatingTexts>;
  className?: string;
};

/**
 * Eigene Bewertung: fünf Sterne als Radiogruppe (44 px je Stern). Derselbe Stern noch einmal nimmt die Bewertung
 * zurück; Pfeile, Pos1/Ende, Ziffern und Entf bedienen sie per Tastatur.
 */
export function VeitRatingInput({
  value,
  onChange,
  disabled = false,
  labelFor,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitRatingInputProps) {
  const t = { ...veitRatingTextsFor(locale), ...texts };
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const focusable = value ?? 1;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const next = veitRatingKeyStep(value, event.key);
    if (next === undefined) return;
    event.preventDefault();
    if (next !== value) onChange(next);
    buttons.current[(next ?? 1) - 1]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel ?? t.group}
      aria-disabled={disabled || undefined}
      className={`flex items-center gap-0.5 ${className}`.trim()}
      onKeyDown={onKeyDown}
    >
      {STARS.map((n) => {
        const filled = value !== null && value >= n;
        return (
          <button
            key={n}
            ref={(element) => {
              buttons.current[n - 1] = element;
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={labelFor ? labelFor(n) : veitRatingStarLabel(t, n)}
            tabIndex={n === focusable ? 0 : -1}
            disabled={disabled}
            className="btn btn-ghost btn-icon text-primary"
            onClick={() => onChange(veitRatingToggle(value, n))}
          >
            <Star className={`size-6 ${filled ? 'fill-current' : ''}`.trim()} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
