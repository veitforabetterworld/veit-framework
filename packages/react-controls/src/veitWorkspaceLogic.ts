import type { VeitContainerStage } from './veitContainerStage.js';
import type { VeitDockPlacement, VeitDockSide } from './veitDock.js';

/**
 * Reine Anordnungslogik von `VeitWorkspace`: Welches Panel dockt wo, was wird Sheet, Reiter oder steht inline? Alles
 * hängt nur an der Containerstufe und an Inhalt/Bedeutung der Props (Grundregel 6).
 */

export type VeitWorkspaceSurfaceMode = 'fill' | 'top';
export type VeitWorkspacePanelCompact = 'sheet' | 'inline' | 'tabs';
export type VeitWorkspaceStageCompact = 'sticky' | 'static' | 'strip' | 'hidden';
export type VeitWorkspaceFooterIn = 'page' | 'end';
export type VeitWorkspaceRegion = 'start' | 'end';

export type VeitWorkspaceDock = {
  /** Schlüssel für React (`start`, `end` oder `combined`). */
  key: 'start' | 'end' | 'combined';
  placement: VeitDockPlacement;
  side: VeitDockSide;
  /** Panels in diesem Dock, unten zuerst: `['start', 'end']` legt `end` auf den Stapel von `start`. */
  parts: readonly VeitWorkspaceRegion[];
  /** Seitendock darf zur schmalen Leiste einklappen (nur ein einzelnes `start`/`end`-Panel mit `collapsible`). */
  collapsible: boolean;
};

export type VeitWorkspaceLayout = {
  docks: readonly VeitWorkspaceDock[];
  /** Panels, die als zusätzlicher Reiter neben `mainTabs` erscheinen. */
  tabs: readonly VeitWorkspaceRegion[];
  /** Panels, die inline unter der Fläche stehen (scrollen mit). */
  inline: readonly VeitWorkspaceRegion[];
  /**
   * Docks schweben über der Fläche (Karte) und melden den verdeckten Bereich (`useVeitDockInset`): bei
   * `surfaceMode="fill"` ohne `main`. Sonst stehen Fläche, `main` und Panels nebeneinander bzw. übereinander.
   */
  overlay: boolean;
  /** Fußleiste unten in der `end`-Spalte statt unter der ganzen Fläche. */
  footerInEnd: boolean;
  /** Fläche und `main` stehen übereinander mit verschiebbarem Teiler (ab mittel). */
  split: boolean;
};

export type VeitWorkspaceLayoutInput = {
  stage: VeitContainerStage;
  surfaceMode: VeitWorkspaceSurfaceMode;
  hasSurface: boolean;
  hasMain: boolean;
  /** Der Host hat Reiter für `main` (`mainTabs`); nur dann können Panels Reiter werden. */
  hasMainTabs: boolean;
  /** `main` füllt die Höhe ohne eigenes Scrollen (z. B. Zeichenfläche). */
  mainFill: boolean;
  start?: { compact: VeitWorkspacePanelCompact; collapsible: boolean } | null;
  end?: { compact: VeitWorkspacePanelCompact; collapsible: boolean; open: boolean } | null;
  footerIn: VeitWorkspaceFooterIn;
};

/**
 * Rolle eines Panels, wenn es nicht angedockt wird. `tabs` braucht Reiter des Hosts (`mainTabs`); `inline` braucht
 * eine scrollende Spalte unter der Fläche (nicht bei vollflächiger Fläche, nicht bei `mainFill`). Sonst Sheet.
 */
function compactRole(compact: VeitWorkspacePanelCompact, input: VeitWorkspaceLayoutInput, overlay: boolean): 'sheet' | 'inline' | 'tabs' {
  if (compact === 'tabs' && input.hasMainTabs) return 'tabs';
  if (compact === 'inline' && !overlay && !input.mainFill) return 'inline';
  return 'sheet';
}

/** Anordnung für eine Stufe. */
export function resolveVeitWorkspaceLayout(input: VeitWorkspaceLayoutInput): VeitWorkspaceLayout {
  const { stage, start, end } = input;
  const endOpen = Boolean(end?.open);
  const overlay = input.surfaceMode === 'fill' && input.hasSurface && !input.hasMain;
  const split = stage !== 'compact' && input.hasSurface && input.hasMain;
  const docks: VeitWorkspaceDock[] = [];
  const tabs: VeitWorkspaceRegion[] = [];
  const inline: VeitWorkspaceRegion[] = [];

  if (stage === 'compact') {
    const sheet: VeitWorkspaceRegion[] = [];
    if (start) {
      const role = compactRole(start.compact, input, overlay);
      if (role === 'sheet') sheet.push('start');
      else (role === 'tabs' ? tabs : inline).push('start');
    }
    if (end && endOpen) {
      const role = compactRole(end.compact, input, overlay);
      if (role === 'sheet') sheet.push('end');
      else (role === 'tabs' ? tabs : inline).push('end');
    }
    if (sheet.length > 0) {
      docks.push({ key: 'combined', placement: 'sheet', side: 'start', parts: sheet, collapsible: false });
    }
    return { docks, tabs, inline, overlay, footerInEnd: false, split: false };
  }

  if (stage === 'medium') {
    if (end && endOpen) {
      const parts: VeitWorkspaceRegion[] = [];
      if (start) {
        if (compactRole(start.compact, input, overlay) === 'tabs') tabs.push('start');
        else parts.push('start');
      }
      parts.push('end');
      docks.push({
        key: parts.length > 1 ? 'combined' : 'end',
        placement: 'side',
        side: 'end',
        parts,
        collapsible: parts.length === 1 && end.collapsible,
      });
    } else if (start) {
      docks.push({ key: 'start', placement: 'side', side: 'start', parts: ['start'], collapsible: start.collapsible });
    }
    return {
      docks,
      tabs,
      inline,
      overlay,
      footerInEnd: input.footerIn === 'end' && endOpen,
      split,
    };
  }

  if (start) docks.push({ key: 'start', placement: 'side', side: 'start', parts: ['start'], collapsible: start.collapsible });
  if (end && endOpen) docks.push({ key: 'end', placement: 'side', side: 'end', parts: ['end'], collapsible: end.collapsible });
  return { docks, tabs, inline, overlay, footerInEnd: input.footerIn === 'end' && endOpen, split };
}

/** Teiler zwischen Fläche und `main`: Anteil der Fläche an der Höhe der Mitte. */
export const VEIT_WORKSPACE_SPLIT_INITIAL = 0.4;
export const VEIT_WORKSPACE_SPLIT_MIN = 0.2;
export const VEIT_WORKSPACE_SPLIT_MAX = 0.75;
/** Schritt der Pfeiltasten am Teiler. */
export const VEIT_WORKSPACE_SPLIT_STEP = 0.05;

export function clampVeitWorkspaceSplit(ratio: number): number {
  if (!Number.isFinite(ratio)) return VEIT_WORKSPACE_SPLIT_INITIAL;
  return Math.min(VEIT_WORKSPACE_SPLIT_MAX, Math.max(VEIT_WORKSPACE_SPLIT_MIN, ratio));
}

/** Gespeicherten Wert lesen (`localStorage`), kaputte oder fremde Werte ergeben den Standard. */
export function parseVeitWorkspaceSplit(raw: string | null | undefined): number {
  if (raw == null || raw.trim() === '') return VEIT_WORKSPACE_SPLIT_INITIAL;
  return clampVeitWorkspaceSplit(Number(raw));
}

/** Schlüssel in `localStorage` für gemerkte Werte eines Arbeitsbereichs. */
export function veitWorkspaceStorageKey(id: string, what: 'split' | 'stage'): string {
  return `veit-workspace:${id}:${what}`;
}

/** Texte von `VeitWorkspace`. */
export type VeitWorkspaceTexts = {
  /** Fläche einblenden (eingeklappter Streifen) bzw. ausblenden. */
  showStage: string;
  hideStage: string;
  /** Klebende Bühne vergrößern / wieder verkleinern (`stage.expandable`). */
  expandStage: string;
  shrinkStage: string;
  /** Teiler zwischen Fläche und Hauptbereich. */
  resize: string;
  /** aria-label der Reiterleiste, wenn der Host keines nennt. */
  tabs: string;
};

export type VeitWorkspaceLocale = 'de' | 'en';

export const veitWorkspaceTexts: Record<VeitWorkspaceLocale, VeitWorkspaceTexts> = {
  de: {
    showStage: 'Bühne einblenden',
    hideStage: 'Bühne ausblenden',
    expandStage: 'Vergrößern',
    shrinkStage: 'Verkleinern',
    resize: 'Größe von Bühne und Inhalt ändern',
    tabs: 'Ansicht',
  },
  en: {
    showStage: 'Show stage',
    hideStage: 'Hide stage',
    expandStage: 'Enlarge',
    shrinkStage: 'Shrink',
    resize: 'Resize stage and content',
    tabs: 'View',
  },
};

export function veitWorkspaceTextsFor(locale: string | undefined): VeitWorkspaceTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitWorkspaceTexts.de : veitWorkspaceTexts.en;
}
