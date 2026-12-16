import { useId, type ReactNode, type RefObject } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';

import { VeitMeasureHost } from './VeitMeasureHost.js';
import { useVeitFit } from './useVeitFit.js';
import { useVeitKnownStage } from './useVeitKnownStage.js';
import { veitStatTilePadding } from './veitCompact.js';
import { veitFitLevels } from './veitFit.js';
import { formatVeitStatValue, veitStatTileTextsFor, type VeitStatTileTexts } from './veitStatTileLogic.js';

export type VeitStatTileTone = 'default' | 'info' | 'success' | 'warning' | 'danger';

export type VeitStatTileDelta = {
  /** Veränderung als Text, z. B. `+12 %` oder `−3 cm seit 6 h`. */
  value: ReactNode;
  direction: 'up' | 'down' | 'flat';
  /** Bedeutung der Veränderung (gestiegene Kosten sind `danger`, gestiegene Einnahmen `success`); Standard neutral. */
  tone?: VeitStatTileTone;
};

export type VeitStatTileProps = {
  label: ReactNode;
  /**
   * Der Wert. Eine Zahl wird mit `locale`/`format` geschrieben und kürzt sich nur, wenn sie nicht passt
   * (`12.480,20 €` → `12.480 €` → `12,5 Tsd. €`); ein Text bleibt, wie er ist (sonst `compactValue`).
   */
  value: number | ReactNode;
  /** `Intl.NumberFormat`-Optionen für eine Zahl, z. B. `{ style: 'currency', currency: 'EUR' }`. */
  format?: Intl.NumberFormatOptions;
  /** Kurzform eines Text-Werts, wenn er nicht passt. */
  compactValue?: ReactNode;
  /** Einheit hinter dem Wert (`cm`, `m³/s`). */
  unit?: ReactNode;
  delta?: VeitStatTileDelta;
  /** Färbt den Wert; bei `size="lg"` auch den Rahmen. */
  tone?: VeitStatTileTone;
  /** Erklärung unter dem Wert (Stand, Quelle, Zeitraum). */
  hint?: ReactNode;
  /** Abzeichen rechts neben dem Label. */
  badge?: ReactNode;
  /** Kleiner Verlauf unter dem Wert; die Zeichnung (SVG) kommt vom Host und füllt `h-8 w-full`. */
  sparkline?: ReactNode;
  /** `sm` für dichte Raster, `md` Standard, `lg` Hero-Wert mit Rahmen in `tone`. */
  size?: 'sm' | 'md' | 'lg';
  /**
   * Die Kachel als Filter (z. B. „Offene Forderungen“ filtert die Liste): ganze Kachel ist ein Knopf. Mit `pressed`
   * als Umschalter (`aria-pressed`), dann in der Primärfarbe umrandet.
   */
  onClick?: () => void;
  pressed?: boolean;
  locale?: string;
  texts?: Partial<VeitStatTileTexts>;
};

/** Abstand und Rahmen je Größe; den Innenabstand liefert `veitStatTilePadding` (lg kompakt 16 statt 20 px). */
const FRAME = {
  sm: 'gap-0.5',
  md: 'gap-1',
  lg: 'gap-1.5 border-2',
} as const;

const VALUE_SIZE = {
  sm: 'text-lg',
  md: 'text-2xl',
  lg: 'text-4xl',
} as const;

const VALUE_TONE: Record<VeitStatTileTone, string> = {
  default: 'text-foreground',
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning-foreground',
  danger: 'text-destructive',
};

const LG_FRAME_TONE: Record<VeitStatTileTone, string> = {
  default: 'border-border bg-card',
  info: 'border-info/50 bg-info/10',
  success: 'border-success/50 bg-success/10',
  warning: 'border-warning/50 bg-warning/10',
  danger: 'border-destructive/50 bg-destructive/10',
};

const DELTA_TONE: Record<VeitStatTileTone, string> = { ...VALUE_TONE, default: 'text-muted-foreground' };
const DELTA_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: ArrowRight } as const;

const PARTS = ['v0', 'v1', 'v2'] as const;
type Part = (typeof PARTS)[number];

/**
 * Eine Kennzahl: Label, Wert mit Einheit, Veränderung, Hinweis, Abzeichen und optional ein kleiner Verlauf. Im
 * `VeitGrid item="stat"` angeordnet. Der Wert kürzt sich nur, wenn er nicht in die Kachel passt (Passt-Messung).
 */
export function VeitStatTile({
  label,
  value,
  format,
  compactValue,
  unit,
  delta,
  tone = 'default',
  hint,
  badge,
  sparkline,
  size = 'md',
  onClick,
  pressed,
  locale,
  texts,
}: VeitStatTileProps) {
  const t = { ...veitStatTileTextsFor(locale), ...texts };
  const labelId = useId();
  const padding = veitStatTilePadding(size, useVeitKnownStage());
  const variants: ReactNode[] =
    typeof value === 'number'
      ? formatVeitStatValue(value, locale, format)
      : compactValue != null
        ? [value, compactValue]
        : [value];
  const names = PARTS.slice(0, variants.length);
  const key = typeof value === 'number' ? variants.join('|') : null;

  const { level, rootRef, measure } = useVeitFit<Part, number>({
    parts: names,
    resolve: veitFitLevels<Part>(({ parts }) => names.map((n) => [parts[n]])),
    initial: 0,
    deps: [key, variants.length, size],
  });
  const shown = Math.min(level, variants.length - 1);
  const shortened = shown > 0 && typeof variants[0] === 'string';

  const valueClass = `font-semibold tracking-tight whitespace-nowrap tabular-nums ${VALUE_SIZE[size]}`;
  const unitNode = unit != null ? <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span> : null;
  const DeltaIcon = delta ? DELTA_ICON[delta.direction] : null;

  const frameTone = pressed
    ? 'border-primary bg-primary/5'
    : size === 'lg'
      ? LG_FRAME_TONE[tone]
      : 'border-border bg-card';
  const Root = onClick ? 'button' : 'div';
  return (
    <Root
      {...(onClick
        ? { type: 'button' as const, onClick, 'aria-pressed': pressed, 'aria-labelledby': labelId }
        : { role: 'group', 'aria-labelledby': labelId })}
      className={`flex min-w-0 flex-col rounded-xl border text-left ${FRAME[size]} ${padding} ${frameTone}${
        onClick ? ' cursor-pointer transition-colors hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-ring' : ''
      }`}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <p id={labelId} className={`m-0 min-w-0 font-medium wrap-break-word hyphens-auto text-muted-foreground ${size === 'lg' ? 'text-sm' : 'text-xs'}`}>
          {label}
        </p>
        {badge ? <span className="flex shrink-0 items-center">{badge}</span> : null}
      </div>
      <div ref={rootRef as RefObject<HTMLDivElement | null>} className="flex min-w-0">
        <VeitMeasureHost>
          {variants.map((v, i) => (
            <span key={i} ref={measure(PARTS[i]!)} className={`block w-max ${valueClass}`}>
              {v}
              {unitNode}
            </span>
          ))}
        </VeitMeasureHost>
        <span className={`min-w-0 truncate ${valueClass} ${VALUE_TONE[tone]}`} title={shortened ? String(variants[0]) : undefined}>
          {shortened ? (
            <>
              <span aria-hidden>{variants[shown]}</span>
              <span className="sr-only">{variants[0]}</span>
            </>
          ) : (
            variants[shown]
          )}
          {unitNode}
        </span>
      </div>
      {delta && DeltaIcon ? (
        <p className={`m-0 flex items-center gap-1 text-xs font-medium ${DELTA_TONE[delta.tone ?? 'default']}`}>
          <DeltaIcon className="size-3.5 shrink-0" aria-hidden />
          <span>{delta.value}</span>
          <span className="sr-only">({t[delta.direction]})</span>
        </p>
      ) : null}
      {sparkline ? <div className="mt-1 h-8 w-full min-w-0">{sparkline}</div> : null}
      {/* Lange Wörter („Rechnungen/Forderungen“) brechen in der Kachel um, statt über den Rand zu laufen. */}
      {hint ? <p className="m-0 text-xs wrap-break-word hyphens-auto text-muted-foreground">{hint}</p> : null}
    </Root>
  );
}
