/**
 * Reine Logik „kompakter auf schmalen Breiten“: wie viel senkrechten Platz Bausteine je Containerstufe bzw. Stufe
 * ihrer Passt-Messung einnehmen. Ohne React und ohne DOM, geprüft in `veitCompact.test.ts`. Alle Maße sind fest
 * (Grundregel 6); Lesbarkeit und Trefferflächen (≥ 44 px bei grobem Zeiger) bleiben.
 */
import type { VeitBoardColumnsMode } from './veitBoardColumnsLogic.js';
import type { VeitContainerStage } from './veitContainerStage.js';
import { veitFitNeed, type VeitFitMeasurement } from './veitFit.js';
import type {
  VeitFilterBarLevel,
  VeitFilterBarPart,
  VeitPageActionBarLayout,
  VeitPageActionBarPart,
} from './veitFilterBarLayout.js';
import type { VeitSplitViewLayout } from './veitSplitViewLogic.js';

// --- VeitPage, VeitSectionLayout --------------------------------------------------------------------------------

/** Abstand zwischen Kopf, Reitern, Inhalt und Spalten einer Seite: kompakt 16 px, ab mittel 24 px. */
export function veitPageGap(stage: VeitContainerStage): 'gap-4' | 'gap-6' {
  return stage === 'compact' ? 'gap-4' : 'gap-6';
}

// --- VeitHead ---------------------------------------------------------------------------------------------------

/** Beschreibung eines Kopfes auf kompakter Stufe höchstens zwei Zeilen (`line-clamp-2`); ohne bekannte Stufe ganz. */
export function veitHeadDescriptionClamp(stage: VeitContainerStage | null): boolean {
  return stage === 'compact';
}

/** `display`-Titel (Hero) erst ab mittel; kompakt die normale Seitentitelgröße. */
export function veitPageHeaderDisplay(size: 'default' | 'display', stage: VeitContainerStage): boolean {
  return size === 'display' && stage !== 'compact';
}

// --- VeitSplitView ----------------------------------------------------------------------------------------------

/**
 * Rahmen des Details: als eigene Seite auf schmalem Container (`detail`) randlos ohne Karte (Kopf und Inhalt bündig
 * mit dem Seitenrand, Kopf mit 8 px statt 12 px oben und unten, Meta einzeilig); sonst eine Karte wie die Liste.
 */
export function veitSplitDetailFrame(kind: VeitSplitViewLayout['kind']): 'card' | 'bare' {
  return kind === 'detail' ? 'bare' : 'card';
}

// --- VeitFilterBar ----------------------------------------------------------------------------------------------

/** Chips neben „Filter“ brauchen mindestens so viel Breite (px), sonst bekommen sie eine eigene Zeile. */
export const VEIT_FILTER_BAR_CHIPS_ROW_MIN_PX = 120;

/**
 * Ohne Suche stehen die Chips (wischbar) in Zeile 1 statt in einer eigenen Zeile darunter, solange neben Sortierung,
 * „Filter (n)“ und `trailing` noch `VEIT_FILTER_BAR_CHIPS_ROW_MIN_PX` frei bleiben. In `inline` stehen sie ohnehin in
 * der Zeile.
 */
export function veitFilterBarChipsInRow(
  { parts: p, gap, available }: VeitFitMeasurement<VeitFilterBarPart>,
  level: VeitFilterBarLevel,
): boolean {
  if (level === 'inline' || p.search > 0 || p.chips <= 0) return false;
  const rest = level === 'minimal' ? [p.filterButton, p.trailing] : level === 'split' ? [p.sort, p.filterButton, p.period, p.count, p.trailing] : [p.sort, p.filterButton, p.trailing];
  const used = veitFitNeed(rest, gap);
  const free = available - used - (used > 0 ? gap : 0);
  return free >= VEIT_FILTER_BAR_CHIPS_ROW_MIN_PX;
}

/**
 * Wo die Trefferzahl steht: `row` in Zeile 1 (`inline`, `split`), `meta` in der Zeile der aktiven Filter (schmal,
 * während gesucht oder gefiltert wird), sonst `hidden` (nur für Screenreader, wird weiter vorgelesen). Ungefiltert sagt
 * die Zahl auf dem Handy wenig und kostet eine eigene Zeile.
 */
export function veitFilterBarCountPlacement(level: VeitFilterBarLevel, filtered: boolean): 'row' | 'meta' | 'hidden' {
  if (level === 'inline' || level === 'split') return 'row';
  return filtered ? 'meta' : 'hidden';
}

// --- VeitBoardColumns -------------------------------------------------------------------------------------------

/**
 * Spaltenkopf: In `pager` nennen die Reiter Titel und Zahl schon; der Kopf ist dann nur für Screenreader da, die
 * Spaltenaktionen stehen rechts in der Reiterzeile. Sonst der sichtbare Kopf.
 */
export function veitBoardColumnHead(mode: VeitBoardColumnsMode): 'visible' | 'tabs' {
  return mode === 'pager' ? 'tabs' : 'visible';
}

// --- VeitChartFrame ---------------------------------------------------------------------------------------------

/**
 * Ort des Vollbild-/Vergrößern-Knopfs: im Kopf neben Titel/Beschreibung; ohne beides am Ende der Werkzeugzeile, sonst
 * neben der Ablesezeile, sonst in einer eigenen Kopfzeile. `none` ohne Knopf.
 */
export function veitChartExpandPlacement(input: {
  expand: boolean;
  head: boolean;
  tools: boolean;
  readout: boolean;
}): 'none' | 'head' | 'tools' | 'readout' {
  if (!input.expand) return 'none';
  if (input.head) return 'head';
  if (input.tools) return 'tools';
  if (input.readout) return 'readout';
  return 'head';
}

// --- VeitEmptyState ---------------------------------------------------------------------------------------------

/**
 * Kleine Form (24 px Innenabstand, Icon 40 px): `size="sm"`, `embedded` oder auf bekannter kompakter Stufe
 * (Hauptspalte einer `VeitPage`, `VeitToolShell`, `VeitWorkspace`). Ohne bekannte Stufe wie bisher.
 */
export function veitEmptyStateSmall(input: {
  size: 'sm' | 'md';
  embedded: boolean;
  stage: VeitContainerStage | null;
}): boolean {
  return input.size === 'sm' || input.embedded || input.stage === 'compact';
}

// --- VeitStatTile -----------------------------------------------------------------------------------------------

/** Innenabstand der Kachel: `lg` auf bekannter kompakter Stufe 16 px statt 20 px. */
export function veitStatTilePadding(size: 'sm' | 'md' | 'lg', stage: VeitContainerStage | null): 'p-3' | 'p-4' | 'p-5' {
  if (size === 'sm') return 'p-3';
  if (size === 'md') return 'p-4';
  return stage === 'compact' ? 'p-4' : 'p-5';
}

// --- VeitToolShell ----------------------------------------------------------------------------------------------

/**
 * Abstände der Leisten unter dem Kopf von `VeitToolShell`. `tabsRow`: `none` (keine), `flush` (Reiter ohne eigenen
 * Abstand unten), `padded` (endet mit 8 px, z. B. Ansicht + Zeitraum). Folgt eine Leiste auf eine mit Abstand unten,
 * bekommt sie oben keinen eigenen (8 px statt 16 px zwischen zwei Leisten); der Inhalt beginnt unter einer solchen
 * Leiste 8 px statt 12 px tiefer.
 */
export function veitToolShellBars(input: {
  tabsRow: 'none' | 'flush' | 'padded';
  period: boolean;
  filterBar: boolean;
}): { period: 'py-2' | 'pb-2'; filterBar: 'py-2' | 'pb-2'; content: 'pt-2' | 'pt-3' } {
  let padded = input.tabsRow === 'padded';
  const period = padded ? 'pb-2' : 'py-2';
  if (input.period) padded = true;
  const filterBar = padded ? 'pb-2' : 'py-2';
  if (input.filterBar) padded = true;
  return { period, filterBar, content: padded ? 'pt-2' : 'pt-3' };
}

// --- VeitPageActionBar ------------------------------------------------------------------------------------------

/** Der Hinweis in der Knopfzeile braucht mindestens so viel freie Breite (px), sonst steht er darüber. */
export const VEIT_PAGE_ACTION_BAR_NOTICE_MIN_PX = 120;

/**
 * Steht der Hinweis (`notice`) in der Knopfzeile (links neben den Knöpfen, höchstens zwei Zeilen)? Ja, wenn neben
 * Zurück, `secondary` (sofern nicht darüber) und `primary` noch `VEIT_PAGE_ACTION_BAR_NOTICE_MIN_PX` frei bleiben und
 * `primary` nicht die ganze Breite nimmt (`align="stretch"` kompakt).
 */
export function veitPageActionBarNoticeInRow(
  { parts: p, gap, available }: VeitFitMeasurement<VeitPageActionBarPart>,
  layout: VeitPageActionBarLayout,
  stretch: boolean,
): boolean {
  if (stretch) return false;
  const used = veitFitNeed([layout.compact ? p.backIcon : p.backLabeled, layout.wrap ? 0 : p.secondary, p.primary], gap);
  return available - used - gap >= VEIT_PAGE_ACTION_BAR_NOTICE_MIN_PX;
}
