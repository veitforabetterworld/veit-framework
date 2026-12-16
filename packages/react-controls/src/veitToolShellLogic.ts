import type { VeitContainerStage } from './veitContainerStage.js';
import type { VeitHeaderBarLevel } from './veitHeaderBarLayout.js';
import type { VeitWorkspaceSurfaceMode } from './veitWorkspaceLogic.js';

/**
 * Reine Logik von `VeitToolShell` (Seitenrahmen eines Werkzeugs): welche Teile eine Variante zeigt, wo die
 * Primäraktion steht, ob Reiter und Ansicht in eine Zeile passen und wie der Inhalt an `VeitWorkspace` geht. Alles
 * hängt nur an Inhalt/Bedeutung der Props und an Messwerten (Grundregel 6).
 */

/** `page`: eigene Seite; `widget`: Kachel auf einer Startseite (feste Höhe); `embed`: öffentliche Einbettung. */
export type VeitToolShellVariant = 'page' | 'widget' | 'embed';
/** `scroll`: Inhalt scrollt; `locked`: Inhalt füllt die Höhe und scrollt selbst (Board, Monat); `canvas`: Fläche. */
export type VeitToolShellContent = 'scroll' | 'locked' | 'canvas';
/** Feste Höhe des Widgets (Tokens `--veit-tool-widget-s|m|l`). */
export type VeitToolShellWidgetSize = 's' | 'm' | 'l';

/** Welche Teile eine Variante zeigt. Was hier `false` ist, rendert die Hülle nicht, auch wenn es übergeben wird. */
export type VeitToolShellParts = {
  /** Zurück-Link und Brotkrumen. */
  back: boolean;
  /** Seitenaktionen, Einstellungen (Zahnrad), Glocke und Konto-Menü. */
  actions: boolean;
  primary: boolean;
  /** Reiter (Datenbereiche) und Ansicht (Darstellung). */
  tabs: boolean;
  filterBar: boolean;
  /** Panels `start`/`end` (Miniatur links, Detail rechts). */
  panels: boolean;
  /** „Vollansicht öffnen“. */
  openFull: boolean;
  /** „Bereitgestellt von“ mit Marke. */
  brand: boolean;
};

export function veitToolShellParts(variant: VeitToolShellVariant): VeitToolShellParts {
  if (variant === 'widget') {
    // Vorschau auf der Startseite: Mini-Kopf mit „Vollansicht öffnen“, ohne Filterleiste und ohne Panels (ein Sheet
    // in einer Kachel wäre zu eng); die Primäraktion bleibt als Icon im Kopf.
    return { back: false, actions: false, primary: true, tabs: true, filterBar: false, panels: false, openFull: true, brand: false };
  }
  if (variant === 'embed') {
    // Nur Ansehen: keine Aktionen, keine Primäraktion, Mini-Kopf mit Marke. Ansicht, Zeitraum und Detail bleiben.
    return { back: false, actions: false, primary: false, tabs: true, filterBar: true, panels: true, openFull: false, brand: true };
  }
  return { back: true, actions: true, primary: true, tabs: true, filterBar: true, panels: true, openFull: false, brand: false };
}

/**
 * Verschachtelung: Eine `VeitToolShell` in einer anderen (Werkzeug als Widget auf der Startseite, in der öffentlichen
 * Einbettung oder als Teil einer anderen Werkzeugseite) zeichnet keinen eigenen Kopf – den Kopf hat die äußere. Die
 * innere übernimmt deren Variante (welche Teile erlaubt sind) und zeigt nur Reiter, Ansicht, Filterleiste und Inhalt;
 * eine Primäraktion entfällt (sie gehört in den Kopf der äußeren).
 */
export function resolveVeitToolShellNesting(input: {
  variant: VeitToolShellVariant;
  /** Variante der umgebenden `VeitToolShell`, `null` ohne. */
  outer: VeitToolShellVariant | null;
}): { variant: VeitToolShellVariant; header: boolean; primary: boolean } {
  if (input.outer == null) return { variant: input.variant, header: true, primary: true };
  return { variant: input.outer, header: false, primary: false };
}

/**
 * Ort der Primäraktion (Frage 3): angeheftet im Kopf; als schwebender Knopf unten rechts nur auf einer Seite und nur,
 * wenn die Kopfzeile nur noch Icons zeigt (Stufe 2 oder 3). Die Stufe wird mit der Primäraktion im Kopf gemessen,
 * damit der Wechsel nicht hin und her springt.
 */
export function veitToolShellPrimaryPlacement(input: {
  variant: VeitToolShellVariant;
  hasPrimary: boolean;
  headerLevel: VeitHeaderBarLevel;
}): 'header' | 'floating' | 'none' {
  if (!input.hasPrimary || !veitToolShellParts(input.variant).primary) return 'none';
  if (input.variant === 'page' && input.headerLevel >= 2) return 'floating';
  return 'header';
}

/** Gemessene Breiten der Reiterzeile in px; `0` heißt „gibt es nicht“. */
export type VeitToolShellRowWidths = {
  /** Innenbreite der Zeile. */
  available: number;
  /** column-gap der Zeile. */
  gap: number;
  /** Alle Reiter ohne Überlauf. */
  tabs: number;
  /** Die ganze Ansichtsgruppe (`segmented`). */
  views: number;
  /** Zeitraum „‹ Heute › Beschriftung“ in voller Breite (`period`, `0`/fehlt = keiner). */
  period?: number;
};

/**
 * Reiter und Ansicht in einer Zeile, wenn alle Reiter und die Ansicht nebeneinander passen; sonst steht die Ansicht
 * unter den Reitern (und die Reiter haben die volle Breite für ihren eigenen Überlauf „Mehr“).
 */
export function resolveVeitToolShellRow(w: VeitToolShellRowWidths): 'single' | 'stacked' | 'select' {
  const period = w.period ?? 0;
  if (w.tabs <= 0 && w.views > 0 && period > 0) {
    // Ansicht und Zeitraum in einer Zeile: passt die Segmentgruppe nicht daneben, wird die Ansicht zur Auswahlliste.
    return w.views + w.gap + period <= w.available ? 'single' : 'select';
  }
  if (w.tabs <= 0 || w.views <= 0) return 'single';
  return w.tabs + w.gap + w.views <= w.available ? 'single' : 'stacked';
}

/** Wie der Inhalt an `VeitWorkspace` geht. */
export function veitToolShellWorkspace(content: VeitToolShellContent): {
  /** Kinder sind die Fläche (`surface`) statt `main`. */
  asSurface: boolean;
  surfaceMode: VeitWorkspaceSurfaceMode;
  /** `main` füllt die Höhe ohne eigenes Scrollen. */
  mainFill: boolean;
  /** Seitenrand und Abstand um den Inhalt. */
  padded: boolean;
} {
  if (content === 'canvas') return { asSurface: true, surfaceMode: 'fill', mainFill: false, padded: false };
  if (content === 'locked') return { asSurface: false, surfaceMode: 'top', mainFill: true, padded: true };
  return { asSurface: false, surfaceMode: 'top', mainFill: false, padded: true };
}

/**
 * Freiraum unter dem Inhalt für den schwebenden Knopf (`pb-tool-fab-clearance`): bei `scroll` am Ende des Inhalts,
 * bei `locked` fest unten (die Fläche endet über dem Knopf, sonst lägen Spaltenfuß eines Boards oder eine
 * Eingabezeile darunter). Eine Fläche (`canvas`) läuft unter dem Knopf durch.
 */
export function veitToolShellFabClearance(input: { content: VeitToolShellContent; floating: boolean }): boolean {
  return input.floating && input.content !== 'canvas';
}

/** Seitenrand je Containerstufe (wie die Zeichnung: 12 / 20 / 28 px). */
export const VEIT_TOOL_SHELL_GUTTER: Record<VeitContainerStage, string> = {
  compact: 'px-3',
  medium: 'px-5',
  wide: 'px-7',
};

/** Texte von `VeitToolShell`. */
export type VeitToolShellTexts = {
  /** Zurück-Link im Kopf (aria-label). */
  back: string;
  /** Zahnrad (immer die letzte Seitenaktion). */
  settings: string;
  /** Widget: Knopf zur ganzen Seite. */
  openFull: string;
  /** Einbettung: vor der Marke. */
  poweredBy: string;
  /** aria-label der Reiter, wenn der Host keines nennt. */
  tabs: string;
  /** aria-label der Ansichtswahl, wenn der Host keines nennt. */
  views: string;
  /** aria-label der Brotkrumen. */
  breadcrumbs: string;
};

export type VeitToolShellLocale = 'de' | 'en';

export const veitToolShellTexts: Record<VeitToolShellLocale, VeitToolShellTexts> = {
  de: {
    back: 'Zurück',
    settings: 'Einstellungen',
    openFull: 'Vollansicht öffnen',
    poweredBy: 'Bereitgestellt von',
    tabs: 'Bereiche',
    views: 'Ansicht',
    breadcrumbs: 'Brotkrumen',
  },
  en: {
    back: 'Back',
    settings: 'Settings',
    openFull: 'Open full view',
    poweredBy: 'Powered by',
    tabs: 'Sections',
    views: 'View',
    breadcrumbs: 'Breadcrumbs',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch, ohne Angabe Deutsch. */
export function veitToolShellTextsFor(locale: string | undefined): VeitToolShellTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitToolShellTexts.de : veitToolShellTexts.en;
}
