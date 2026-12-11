/**
 * Diagramm-Rahmen und Legende ohne React: Höhe aus Seitenverhältnis, Darstellung je Containerstufe, Marken ausdünnen,
 * Texte. Tests in `veitChartTime.test.ts`. Die Zeichnung selbst bleibt beim Host.
 */
import type { VeitContainerStage } from './veitContainerStage.js';

/** Seitenverhältnis (Breite / Höhe) je Containerstufe. */
export type VeitChartAspect = { compact: number; medium: number; wide: number };

/**
 * Standard wie die Ganglinie im Hochwasserdienst: kompakt 4:3, mittel 16:8, breit 16:7. Ein Diagramm mit anderem
 * Zweck (Sparkline, Abflusskurve) nennt eigene Werte über `aspect`.
 */
export const VEIT_CHART_ASPECT: VeitChartAspect = { compact: 4 / 3, medium: 16 / 8, wide: 16 / 7 };

/** Kleinste Zeichenhöhe in px (Sparkline-Höhe), damit ein breites Verhältnis auf schmalem Container nicht zur Linie wird (fest). */
export const VEIT_CHART_MIN_HEIGHT_PX = 48;

/** Wie der Host auf dieser Stufe zeichnet (Grundregel 6: fest je Stufe, nicht per Prop). */
export type VeitChartLayout = {
  /** y-Beschriftung `inside` (über der Gitterlinie im Diagramm) oder `outside` (eigene Spalte links). */
  yLabels: 'inside' | 'outside';
  /** Jede wievielte x-Marke beschriftet wird (`veitChartTicks`). */
  xTickStep: 1 | 2;
  /** Zweite y-Achse zeichnen? Kompakt nicht: die Serie steht dann als eigene Legendenzeile (`detail`). */
  secondaryAxis: boolean;
  /** `readout`: kein schwebender Tooltip, der Wert steht in der Ablesezeile; `hover`: Tooltip erlaubt. */
  tooltip: 'readout' | 'hover';
  /** Legende als Chips unter dem Diagramm (kompakt) oder als Zeile. */
  legend: 'chips' | 'row';
};

const COMPACT_LAYOUT: VeitChartLayout = {
  yLabels: 'inside',
  xTickStep: 2,
  secondaryAxis: false,
  tooltip: 'readout',
  legend: 'chips',
};

const ROOMY_LAYOUT: VeitChartLayout = {
  yLabels: 'outside',
  xTickStep: 1,
  secondaryAxis: true,
  tooltip: 'hover',
  legend: 'row',
};

export function resolveVeitChartLayout(stage: VeitContainerStage): VeitChartLayout {
  return stage === 'compact' ? COMPACT_LAYOUT : ROOMY_LAYOUT;
}

/** Seitenverhältnis der Stufe; ungültige Angaben (≤ 0, NaN) fallen auf den Standard zurück. */
export function veitChartAspectFor(stage: VeitContainerStage, aspect?: Partial<VeitChartAspect>): number {
  const value = aspect?.[stage];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : VEIT_CHART_ASPECT[stage];
}

/** Zeichenhöhe in ganzen px aus Breite und Seitenverhältnis, mindestens `VEIT_CHART_MIN_HEIGHT_PX`. */
export function veitChartHeight(width: number, ratio: number): number {
  if (!(width > 0) || !(ratio > 0)) return 0;
  return Math.max(VEIT_CHART_MIN_HEIGHT_PX, Math.round(width / ratio));
}

/**
 * Marken ausdünnen: jede `step`-te bleibt, die letzte immer (Ende der Achse). Für `layout.xTickStep`.
 */
export function veitChartTicks<T>(ticks: readonly T[], step: number): T[] {
  if (step <= 1 || ticks.length <= 2) return [...ticks];
  const last = ticks.length - 1;
  const kept: number[] = [];
  for (let i = 0; i < last; i += step) kept.push(i);
  // Eine Marke zu dicht vor der letzten (Abstand < step) fällt weg, damit sich nichts überlappt.
  if (kept.length > 1 && last - (kept[kept.length - 1] as number) < step) kept.pop();
  kept.push(last);
  return kept.map((i) => ticks[i] as T);
}

/** Hochformat (Vollbild auf dem Handy): Hinweis „Gerät drehen“. */
export function veitChartIsPortrait(width: number, height: number): boolean {
  return width > 0 && height > width;
}

/** Texte von `VeitChartFrame` und `VeitLegend`. */
export type VeitChartTexts = {
  fullscreen: string;
  expand: string;
  close: string;
  rotate: string;
  previous: string;
  next: string;
  legend: string;
  showLegend: string;
  hideLegend: string;
};

export const veitChartTexts: Record<'de' | 'en', VeitChartTexts> = {
  de: {
    fullscreen: 'Vollbild',
    expand: 'Vergrößern',
    close: 'Schließen',
    rotate: 'Gerät quer halten für mehr Platz',
    previous: 'Vorheriger Zeitraum',
    next: 'Nächster Zeitraum',
    legend: 'Legende',
    showLegend: 'Legende zeigen',
    hideLegend: 'Legende ausblenden',
  },
  en: {
    fullscreen: 'Full screen',
    expand: 'Expand',
    close: 'Close',
    rotate: 'Turn your device sideways for more room',
    previous: 'Previous period',
    next: 'Next period',
    legend: 'Legend',
    showLegend: 'Show legend',
    hideLegend: 'Hide legend',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitChartTextsFor(locale: string | undefined): VeitChartTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitChartTexts.de : veitChartTexts.en;
}
