/**
 * Reine Logik des gemeinsamen Kopfmusters von `VeitPageHeader`, `VeitPage` und `VeitPanel` (Komponentenplan K8):
 * Aktionen rechts neben dem Titel, wenn beide in eine Zeile passen, sonst darunter; Brotkrumen kompakt nur als
 * „‹ Elternteil“; Begleitspalte der Seite daneben, wenn Hauptspalte und Spalte nebeneinander passen. Ohne DOM testbar.
 * Alle Maße sind fest (Grundregel 6).
 */
import { VEIT_CONTAINER_STAGE_HYSTERESIS_PX, type VeitContainerStage } from './veitContainerStage.js';
import { veitFits, type VeitFitMeasurement } from './veitFit.js';

/** `inline`: Aktionen rechts neben dem Titel; `stacked`: Aktionen unter dem Titel. */
export type VeitHeadLayout = 'inline' | 'stacked';

/**
 * Gemessene Teile eines Kopfes: Titelzeile (Icon, Titel, Zähler, Badge) in einer Zeile, die Beschreibung in einer
 * Zeile (`0` = keine) und die Aktionen.
 */
export const VEIT_HEAD_PARTS = ['title', 'description', 'actions'] as const;
export type VeitHeadPart = (typeof VEIT_HEAD_PARTS)[number];

/**
 * Mindestbreite der Textspalte (px) neben den Aktionen, wenn es eine Beschreibung gibt: Darunter würde die
 * Beschreibung zu einem schmalen Streifen umbrechen, die Aktionen gehen dann unter den Titel (fest, Grundregel 6).
 */
export const VEIT_HEAD_DESCRIPTION_MIN_PX = 320;

/** Platzbedarf der Textspalte: Titelzeile, mit Beschreibung mindestens deren Breite bis `VEIT_HEAD_DESCRIPTION_MIN_PX`. */
export function veitHeadTextNeed(parts: Pick<Record<VeitHeadPart, number>, 'title' | 'description'>): number {
  if (parts.description <= 0) return parts.title;
  return Math.max(parts.title, Math.min(parts.description, VEIT_HEAD_DESCRIPTION_MIN_PX));
}

/** Eine kurze Aktion (Icon-Knopf oder kurzer Knopf, z. B. „Auf Karte“, „Neues Mundstück“) ist höchstens so breit (px). */
export const VEIT_HEAD_SHORT_ACTIONS_PX = 160;
/** Neben einer kurzen Aktion bleibt die Textspalte mindestens so breit (px); Titel und Beschreibung brechen darin um. */
export const VEIT_HEAD_SHORT_TEXT_MIN_PX = 160;

/**
 * Aktionen stehen neben dem Titel, solange Titelzeile und Aktionen ungebrochen nebeneinander passen und eine
 * Beschreibung daneben noch mindestens `VEIT_HEAD_DESCRIPTION_MIN_PX` breit bleibt (oder ganz in eine Zeile passt).
 * Eine kurze Aktion (≤ `VEIT_HEAD_SHORT_ACTIONS_PX`) bleibt auch schmal neben dem Titel, solange die Textspalte
 * daneben mindestens `VEIT_HEAD_SHORT_TEXT_MIN_PX` (bzw. die Titelzeile, wenn sie schmaler ist) breit bleibt.
 */
export function resolveVeitHeadLayout({ available, gap, parts }: VeitFitMeasurement<VeitHeadPart>): VeitHeadLayout {
  if (parts.actions <= 0) return 'inline';
  if (veitFits([veitHeadTextNeed(parts), parts.actions], gap, available)) return 'inline';
  if (parts.actions <= VEIT_HEAD_SHORT_ACTIONS_PX) {
    const text = Math.min(parts.title, VEIT_HEAD_SHORT_TEXT_MIN_PX);
    if (veitFits([text, parts.actions], gap, available)) return 'inline';
  }
  return 'stacked';
}

/** Ein Eintrag der Brotkrumen: übergeordnete Seite mit Ziel. Die aktuelle Seite ist der Titel. */
export type VeitBreadcrumb = { label: string; to: string };

/**
 * Was von den Brotkrumen zu sehen ist: auf kompaktem Container nur die direkte Elternseite („‹ Elternteil“), sonst die
 * ganze Kette mit der aktuellen Seite am Ende. Ohne Einträge nichts.
 */
export function resolveVeitBreadcrumbs<T>(
  crumbs: readonly T[] | undefined,
  stage: VeitContainerStage,
): { mode: 'none' } | { mode: 'parent'; parent: T } | { mode: 'chain'; items: readonly T[] } {
  if (crumbs == null || crumbs.length === 0) return { mode: 'none' };
  if (stage === 'compact') return { mode: 'parent', parent: crumbs[crumbs.length - 1]! };
  return { mode: 'chain', items: crumbs };
}

/** Breite der Begleitspalte (`VeitPage aside`): `sm` 18 rem, `md` 22 rem. */
export type VeitPageAsideWidth = 'sm' | 'md';

/** Mindestbreite der Hauptspalte neben einer Begleitspalte (rem). */
export const VEIT_PAGE_MAIN_MIN_REM = 36;
/** Breite der Begleitspalte je Größe (rem). */
export const VEIT_PAGE_ASIDE_REM: Record<VeitPageAsideWidth, number> = { sm: 18, md: 22 };
/** Abstand zwischen Haupt- und Begleitspalte (rem, = `gap-6`). */
export const VEIT_PAGE_COLUMN_GAP_REM = 1.5;

/** Platzbedarf (px) für Hauptspalte + Abstand + Begleitspalte. */
export function veitPageAsideNeedPx(asideWidth: VeitPageAsideWidth, remPx = 16): number {
  return (VEIT_PAGE_MAIN_MIN_REM + VEIT_PAGE_COLUMN_GAP_REM + VEIT_PAGE_ASIDE_REM[asideWidth]) * remPx;
}

/**
 * Stehen Haupt- und Begleitspalte nebeneinander? Mit `previous` gilt dieselbe Hysterese wie bei den Containerstufen:
 * nebeneinander ab genau dem Platzbedarf, zurück untereinander erst, wenn die Breite mehr als 8 px darunter liegt.
 */
export function resolveVeitPageAsideBeside(
  width: number,
  asideWidth: VeitPageAsideWidth,
  remPx = 16,
  previous?: boolean | null,
): boolean {
  const need = veitPageAsideNeedPx(asideWidth, remPx);
  if (previous) return width >= need - VEIT_CONTAINER_STAGE_HYSTERESIS_PX;
  return width >= need;
}
