/**
 * Reine Logik von `VeitSectionLayout` (Abschnitte + Navigation, Komponentenplan Nr. 17), ohne React und ohne DOM;
 * geprüft in `veitSectionLayoutLogic.test.ts`.
 */

import type { VeitContainerStage } from './veitContainerStage.js';

/** Was die Logik von einem Abschnitt braucht. */
export type VeitSectionLike = {
  id: string;
  /** Gefahrenzone: steht immer zuletzt. */
  danger?: boolean;
  /** Überschrift einer Gruppe in der Navigation (aufeinanderfolgende Abschnitte mit gleichem Wert). */
  group?: string;
  /** Nur `routes`: Startseite (Übersicht); kompakt steht sie mit der Übersichtsliste auf einer Seite. */
  overview?: boolean;
};

export type VeitSectionMode = 'anchor' | 'routes';
export type VeitSectionNarrow = 'hub' | 'select';

/**
 * Form der Navigation: `side` (linke, mitlaufende Liste), `tabs` (klebende Reiter), `hub` (Übersichtsliste, jeder
 * Abschnitt eine eigene Ansicht mit Zurück), `select` (Auswahl „Abschnitt“) oder `none` (keine Navigation).
 */
export type VeitSectionNav = 'side' | 'tabs' | 'hub' | 'select' | 'none';

/**
 * Stufe von `VeitSectionLayout`: Füllt es die Hauptspalte einer `VeitPage` (eigene Breite ≥ Breite der Hauptspalte),
 * gilt die Stufe der Seite, die ohne ihren Rand gemessen wird (sonst erreichte es in `VeitPage width="default"` nie
 * „breit“: 1152 px Seite minus 2 × 32 px Rand < 1100 px). Sonst die eigene Messung.
 */
export function resolveVeitSectionStage(
  own: VeitContainerStage,
  ownWidth: number,
  page: { stage: VeitContainerStage; width: number } | null,
): VeitContainerStage {
  if (page == null || page.width <= 0 || ownWidth <= 0) return own;
  return ownWidth >= page.width - 1 ? page.stage : own;
}

/** Unter dieser Zahl Abschnitte (Standard) hat `anchor` unterhalb von „breit“ keine Navigation. */
export const VEIT_SECTION_MIN_SECTIONS = 4;
/** Abstand (px) der Lesekante unter der Navigation bzw. dem oberen Rand; Abschnitte rasten so weit darunter ein. */
export const VEIT_SECTION_SPY_OFFSET_PX = 16;
/** So nah (px) am Ende der Seite gilt der letzte Abschnitt als aktiv (er erreicht die Lesekante sonst nie). */
export const VEIT_SECTION_END_SLACK_PX = 2;

/** Gefahrenzonen ans Ende, sonst bleibt die Reihenfolge (stabil). */
export function orderVeitSections<T extends VeitSectionLike>(sections: readonly T[]): T[] {
  return [...sections.filter((s) => !s.danger), ...sections.filter((s) => s.danger)];
}

/**
 * Navigation je Stufe: breit `side`; mittel `tabs`; kompakt `narrow` (`hub` oder `select`). Im Modus `anchor` gibt
 * es unterhalb von „breit“ bei weniger als `minSections` Abschnitten keine Navigation (alles steht untereinander).
 * `routes` braucht immer eine Navigation, sonst wären Abschnitte nicht erreichbar.
 */
export function resolveVeitSectionNav({
  stage,
  mode,
  narrow,
  count,
  minSections = VEIT_SECTION_MIN_SECTIONS,
}: {
  stage: VeitContainerStage;
  mode: VeitSectionMode;
  narrow: VeitSectionNarrow;
  count: number;
  minSections?: number;
}): VeitSectionNav {
  if (stage === 'wide') return 'side';
  if (mode === 'anchor' && count < minSections) return 'none';
  return stage === 'medium' ? 'tabs' : narrow;
}

/**
 * Scroll-Spy: aktiv ist der letzte Abschnitt, dessen Oberkante die Lesekante (`line`) erreicht hat; vor dem ersten
 * der erste. Am Ende der Seite der letzte, weil kurze Schlussabschnitte die Kante sonst nie erreichen.
 */
export function resolveVeitSectionSpy(
  tops: readonly { id: string; top: number }[],
  line: number,
  atEnd: boolean,
): string | null {
  if (tops.length === 0) return null;
  if (atEnd) return tops[tops.length - 1]!.id;
  let active = tops[0]!.id;
  for (const { id, top } of tops) {
    if (top <= line) active = id;
    else break;
  }
  return active;
}

/** Ist ein Scroll-Bereich am Ende? */
export function veitScrolledToEnd(scrollTop: number, clientHeight: number, scrollHeight: number): boolean {
  return scrollHeight - clientHeight > VEIT_SECTION_END_SLACK_PX && scrollTop + clientHeight >= scrollHeight - VEIT_SECTION_END_SLACK_PX;
}

/** Nachbarn eines Abschnitts in der angezeigten Reihenfolge (für Wischen auf kompakt). */
export function veitSectionNeighbors<T extends VeitSectionLike>(
  ordered: readonly T[],
  id: string | null | undefined,
): { prev: T | null; next: T | null } {
  const index = ordered.findIndex((s) => s.id === id);
  if (index < 0) return { prev: null, next: null };
  return { prev: ordered[index - 1] ?? null, next: ordered[index + 1] ?? null };
}

export type VeitSectionGroup<T> = { group?: string; danger: boolean; items: T[] };

/**
 * Gruppen für Navigation und Übersichtsliste: aufeinanderfolgende Abschnitte mit gleichem `group`; Gefahrenzonen
 * bilden immer die letzte, eigene Gruppe. Erwartet die Reihenfolge aus {@link orderVeitSections}.
 */
export function veitSectionGroups<T extends VeitSectionLike>(ordered: readonly T[]): VeitSectionGroup<T>[] {
  const groups: VeitSectionGroup<T>[] = [];
  for (const section of ordered) {
    const danger = Boolean(section.danger);
    const last = groups[groups.length - 1];
    if (last && last.danger === danger && (danger || last.group === section.group)) last.items.push(section);
    else groups.push({ group: danger ? undefined : section.group, danger, items: [section] });
  }
  return groups;
}

/** Abschnitts-id aus einem URL-Hash (`#sicherheit`), wenn es den Abschnitt gibt. */
export function veitSectionFromHash(hash: string, sections: readonly VeitSectionLike[]): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return null;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    // Ungültige Kodierung: so lassen.
  }
  return sections.some((s) => s.id === id) ? id : null;
}
