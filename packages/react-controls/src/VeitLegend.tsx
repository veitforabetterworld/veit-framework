import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { useVeitContainerStage } from './useVeitContainerStage.js';
import { veitChartTextsFor, type VeitChartTexts } from './veitChart.js';

/** Muster eines Legendeneintrags; dieselben Muster zeichnet der Host im Diagramm bzw. auf der Karte. */
export type VeitLegendSwatch = 'dot' | 'ring' | 'square' | 'line' | 'dash' | 'area';

export type VeitLegendItem = {
  label: ReactNode;
  swatch: VeitLegendSwatch;
  /**
   * Farbe als Textfarb-Klasse aus dem Theme (`text-series-observed`, `text-band-1`, `text-primary` …); das Muster
   * zeichnet in `currentColor`. Keine Farbwerte im TS.
   */
  colorClass: string;
  /** Zusatz hinter dem Namen, gedämpft (z. B. „rechte Achse, m³/s“ für eine Serie ohne eigene Achse). */
  detail?: ReactNode;
};

export type VeitLegendRamp = {
  /**
   * Hintergrund-Klassen je Stufe von links nach rechts (`bg-rain-1` …), oder eine Klasse mit Verlauf
   * (`bg-depth-ramp`) für eine stufenlose Skala.
   */
  stops: readonly string[];
  /** Beschriftungen unter der Skala, gleichmäßig verteilt (Anfang, …, Ende). */
  labels: readonly ReactNode[];
};

export type VeitLegendProps = {
  title?: ReactNode;
  items?: readonly VeitLegendItem[];
  ramp?: VeitLegendRamp;
  /** Einheit der Skala, hinter dem Titel (z. B. `mm/h`). */
  unit?: ReactNode;
  /**
   * Als Overlay auf Karte oder Bühne: Glas-Kasten mit Titel, der auf- und zuklappt. Auf kompakter Stufe (aus dem
   * umgebenden `VeitContainerStageProvider`) startet er zu, sonst offen.
   */
  collapsible?: boolean;
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitChartTexts>;
  className?: string;
};

const SWATCH: Record<VeitLegendSwatch, string> = {
  dot: 'size-2.5 rounded-full bg-current',
  ring: 'size-2.5 rounded-full border-2 border-current',
  square: 'size-2.5 rounded-sm bg-current',
  line: 'h-1 w-4 rounded-full bg-current',
  dash: 'h-0 w-4 border-t-2 border-dashed border-current',
  area: 'h-2.5 w-4 rounded-sm border-t-2 border-current bg-current/30',
};

/** Muster allein, z. B. für eine Zeile in einer eigenen Liste. */
export function VeitLegendSwatchMark({ swatch, colorClass }: Pick<VeitLegendItem, 'swatch' | 'colorClass'>) {
  return (
    <span className={`inline-flex w-4 shrink-0 items-center justify-center ${colorClass}`} aria-hidden>
      <span className={`block ${SWATCH[swatch]}`} />
    </span>
  );
}

/** Einträge als Zeile (`row`), untereinander (`list`) oder als Chips (Diagramm auf kompakter Stufe). */
export function VeitLegendItems({
  items,
  look,
  ariaLabel,
}: {
  items: readonly VeitLegendItem[];
  look: 'row' | 'list' | 'chips';
  ariaLabel?: string;
}) {
  const listClass =
    look === 'list' ? 'flex flex-col gap-1.5' : look === 'chips' ? 'flex flex-wrap gap-1.5' : 'flex flex-wrap gap-x-3 gap-y-1';
  const itemClass =
    look === 'chips'
      ? 'inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border px-2 py-0.5'
      : 'inline-flex min-w-0 items-center gap-1.5';
  return (
    <ul aria-label={ariaLabel} className={`m-0 list-none p-0 text-xs text-muted-foreground ${listClass}`}>
      {items.map((item, i) => (
        <li key={i} className={itemClass}>
          <VeitLegendSwatchMark swatch={item.swatch} colorClass={item.colorClass} />
          <span className="min-w-0">
            {item.label}
            {item.detail != null ? <span className="text-muted-foreground/80"> · {item.detail}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RampScale({ ramp }: { ramp: VeitLegendRamp }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex h-2.5 overflow-hidden rounded" aria-hidden>
        {ramp.stops.map((stop, i) => (
          <span key={i} className={`block min-w-0 flex-1 ${stop}`} />
        ))}
      </div>
      <div className="flex justify-between gap-2 text-xs tabular-nums text-muted-foreground">
        {ramp.labels.map((label, i) => (
          <span key={i} className="min-w-0">
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Legende für Karten und Diagramme (K9): Einträge mit Muster (Punkt, Ring, Quadrat, Linie, gestrichelt, Fläche) oder
 * eine Farbskala mit Einheit. Im Panel als Zeile, die umbricht; mit `collapsible` als Glas-Overlay, das auf
 * kompakter Stufe nur den Titel zeigt. Kein eigener Rahmen außer im Overlay (Grundregel 2).
 */
export function VeitLegend({
  title,
  items,
  ramp,
  unit,
  collapsible = false,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitLegendProps) {
  const t = { ...veitChartTextsFor(locale), ...texts };
  const stage = useVeitContainerStage();
  const [openOverride, setOpenOverride] = useState<boolean | null>(null);
  const bodyId = useId();
  const titleId = useId();
  const open = openOverride ?? stage !== 'compact';
  const name = ariaLabel ?? (typeof title === 'string' ? title : t.legend);

  const heading =
    title != null || unit != null ? (
      <span className="min-w-0 truncate">
        {title}
        {unit != null ? <span className="font-normal text-muted-foreground"> ({unit})</span> : null}
      </span>
    ) : null;

  const body = (
    <div className="flex min-w-0 flex-col gap-2">
      {ramp ? <RampScale ramp={ramp} /> : null}
      {items && items.length > 0 ? (
        <VeitLegendItems items={items} look={collapsible ? 'list' : 'row'} ariaLabel={heading ? undefined : name} />
      ) : null}
    </div>
  );

  if (!collapsible) {
    return (
      <div
        role="group"
        aria-label={heading ? undefined : name}
        aria-labelledby={heading ? titleId : undefined}
        className={`flex min-w-0 flex-col gap-1.5 ${className}`.trim()}
      >
        {heading ? (
          <span id={titleId} className="text-xs font-medium text-foreground">
            {heading}
          </span>
        ) : null}
        {body}
      </div>
    );
  }

  return (
    <div
      className={`flex w-legend-overlay max-w-full min-w-0 flex-col rounded-xl border border-glass-border bg-glass text-glass-foreground shadow-glass backdrop-blur-glass ${className}`.trim()}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        title={open ? t.hideLegend : t.showLegend}
        onClick={() => setOpenOverride(!open)}
        className="flex min-h-overlay-target w-full touch-manipulation items-center gap-2 rounded-xl px-2.5 text-left text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-overlay-target-coarse"
      >
        <span className="min-w-0 flex-1 truncate">{heading ?? t.legend}</span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <div id={bodyId} role="group" aria-label={name} hidden={!open} className="px-2.5 pb-2.5">
        {body}
      </div>
    </div>
  );
}
