import { VEIT_CONTAINER_STAGE_MEDIUM_PX, VEIT_CONTAINER_STAGE_WIDE_PX, type VeitContainerStage } from './veitContainerStage.js';

/**
 * Art der Kinder eines `VeitGrid`. Je Art legt das Framework Mindestbreite je Containerstufe, Höchstzahl Spalten und
 * Abstand fest (Tokens `--veit-grid-<item>-*` in `theme.css`, Grundregel 6). Es gibt keine freien `min`/`max`/`gap`.
 */
export type VeitGridItemKind = 'choice' | 'choice-icon' | 'stat' | 'tile' | 'card' | 'media' | 'companion';

export const VEIT_GRID_ITEM_KINDS: readonly VeitGridItemKind[] = [
  'choice',
  'choice-icon',
  'stat',
  'tile',
  'card',
  'media',
  'companion',
];

/** Breite eines Rasterfelds: eine Spalte, zwei Spalten oder die ganze Zeile. */
export type VeitGridSpan = 1 | 2 | 'full';

/** Maße einer Raster-Art auf einer Stufe, in px. */
export type VeitGridMetrics = { min: number; max: number; gap: number };

/**
 * Stufe für die Mindestbreite: dieselben Grenzen wie die Container-Query-Varianten `@stage-medium:`/`@stage-wide:`,
 * also ohne Hysterese (das Raster wechselt per CSS genau an der Grenze).
 */
export function veitGridStage(width: number): VeitContainerStage {
  if (width >= VEIT_CONTAINER_STAGE_WIDE_PX) return 'wide';
  if (width >= VEIT_CONTAINER_STAGE_MEDIUM_PX) return 'medium';
  return 'compact';
}

/**
 * Spaltenzahl wie im Browser für `repeat(auto-fill, minmax(max(min(100%, min), (100% - (max - 1) * gap) / max), 1fr))`:
 * so viele Spalten, wie mit Mindestbreite und Abstand in die Breite passen, mindestens 1, höchstens `max`.
 */
export function veitGridColumns(width: number, { min, max, gap }: VeitGridMetrics): number {
  if (!(width > 0) || !(max >= 1)) return 1;
  const capped = (width - (max - 1) * gap) / max;
  const track = Math.max(Math.min(width, min), capped);
  if (!(track > 0)) return 1;
  // Kleine Reserve gegen Rundung: (width + gap) / (capped + gap) ist rechnerisch genau max.
  const fit = Math.floor((width + gap) / (track + gap) + 1e-6);
  return Math.max(1, Math.min(max, fit));
}

/** Tatsächliche Spannweite eines Felds: nie mehr Spalten, als das Raster hat (sonst entstünde eine Zusatzspalte). */
export function veitGridSpan(span: VeitGridSpan, columns: number | null): 1 | 2 | 'full' {
  if (span === 'full') return 'full';
  if (span === 2 && columns != null && columns >= 2) return 2;
  return 1;
}

/** Eine CSS-Länge (`9rem`, `12px`, `0.75rem`, `4`) in px; `rem`/`em` über die Schriftgröße der Wurzel. */
export function parseVeitCssLength(value: string, remPx = 16): number {
  const text = value.trim();
  const match = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(text);
  if (match == null) return Number.NaN;
  const n = Number(match[1]);
  return match[2] === 'rem' || match[2] === 'em' ? n * remPx : n;
}

/**
 * Maße einer Raster-Art auf der Stufe ihrer Breite aus den Custom Properties von `theme.css`; `read(name)` liefert den
 * Wert einer Property (im Browser `getComputedStyle(el).getPropertyValue`). Fehlt ein Wert, ist das Ergebnis `null`.
 */
export function readVeitGridMetrics(
  item: VeitGridItemKind,
  width: number,
  read: (name: string) => string,
  remPx = 16,
): VeitGridMetrics | null {
  const stage = veitGridStage(width);
  const min = parseVeitCssLength(read(`--veit-grid-${item}-min-${stage}`), remPx);
  const max = parseVeitCssLength(read(`--veit-grid-${item}-max`), remPx);
  const gap = parseVeitCssLength(read(`--veit-grid-${item}-gap`), remPx);
  if (![min, max, gap].every(Number.isFinite)) return null;
  return { min, max, gap };
}
