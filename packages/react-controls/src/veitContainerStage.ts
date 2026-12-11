/**
 * Gemeinsame Containerstufen aller Flächen-Layouts: kompakt < 700 px ≤ mittel < 1100 px ≤ breit, gemessen am
 * Container (nie am Viewport). Grenzen und Hysterese sind fest (Grundregel 6), nicht per Prop änderbar. Die Werte
 * stehen auch als `--veit-stage-medium`/`--veit-stage-wide` in `theme.css`.
 */

export type VeitContainerStage = 'compact' | 'medium' | 'wide';

/** Ab dieser Breite (px) ist ein Container `medium`. */
export const VEIT_CONTAINER_STAGE_MEDIUM_PX = 700;
/** Ab dieser Breite (px) ist ein Container `wide`. */
export const VEIT_CONTAINER_STAGE_WIDE_PX = 1100;
/** Abwärts wechselt die Stufe erst, wenn die Breite so weit (px) unter der Grenze liegt (gegen Flackern). */
export const VEIT_CONTAINER_STAGE_HYSTERESIS_PX = 8;

/** Stufen von schmal nach breit. */
export const VEIT_CONTAINER_STAGES: readonly VeitContainerStage[] = ['compact', 'medium', 'wide'];

/** Stufe ohne Messung (SSR, Thumbnail, erste Darstellung). */
export const VEIT_CONTAINER_STAGE_INITIAL: VeitContainerStage = 'compact';

function rank(stage: VeitContainerStage): number {
  return VEIT_CONTAINER_STAGES.indexOf(stage);
}

function stageFor(width: number): VeitContainerStage {
  if (width >= VEIT_CONTAINER_STAGE_WIDE_PX) return 'wide';
  if (width >= VEIT_CONTAINER_STAGE_MEDIUM_PX) return 'medium';
  return 'compact';
}

/**
 * Stufe für eine gemessene Breite. Mit `previous` gilt Hysterese: Aufwärts wechselt die Stufe genau an der Grenze,
 * abwärts erst, wenn die Breite mehr als `VEIT_CONTAINER_STAGE_HYSTERESIS_PX` darunter liegt. So kippt ein Layout
 * nicht hin und her, wenn z. B. ein Scrollbalken die Breite um ein paar Pixel ändert.
 */
export function resolveVeitContainerStage(width: number, previous?: VeitContainerStage | null): VeitContainerStage {
  const raw = stageFor(width);
  if (previous == null || rank(raw) >= rank(previous)) return raw;
  const held = stageFor(width + VEIT_CONTAINER_STAGE_HYSTERESIS_PX);
  return rank(held) < rank(previous) ? held : previous;
}

/** Ist `stage` mindestens `min`? (z. B. `veitStageAtLeast(stage, 'medium')` für „ab mittel“) */
export function veitStageAtLeast(stage: VeitContainerStage, min: VeitContainerStage): boolean {
  return rank(stage) >= rank(min);
}

/**
 * Feste Einzelgrenze eines Bausteins (z. B. `VeitNumberField` inline ab 420 px), mit derselben Hysterese wie die
 * Stufen: Aufwärts gilt sie genau an `minPx`, abwärts erst, wenn die Breite mehr als
 * `VEIT_CONTAINER_STAGE_HYSTERESIS_PX` darunter liegt. Ohne `previous` (erste Messung) ohne Hysterese.
 */
export function veitWidthAtLeast(width: number, minPx: number, previous?: boolean | null): boolean {
  if (width >= minPx) return true;
  if (previous === true) return width >= minPx - VEIT_CONTAINER_STAGE_HYSTERESIS_PX;
  return false;
}
