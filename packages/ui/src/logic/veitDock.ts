/**
 * Reine Logik von `VeitDockPanel` (Sheet-Rastpunkte, Loslassen, Tastatur, verdeckter Bereich). Alle Werte sind fest
 * (Grundregel 6): keine Props für Rastpunkte, Schwellen oder Breiten. Die Maße stehen auch in `theme.css`
 * (`--veit-dock-*`).
 */

export type VeitDockSnap = 'peek' | 'half' | 'full';
export type VeitDockPlacement = 'side' | 'sheet';
export type VeitDockSide = 'start' | 'end';

/** Rastpunkte von niedrig nach hoch. */
export const VEIT_DOCK_SNAPS: readonly VeitDockSnap[] = ['peek', 'half', 'full'];

/** Rastpunkt ohne Vorgabe des Hosts. */
export const VEIT_DOCK_SNAP_INITIAL: VeitDockSnap = 'peek';

/** peek: Höhe folgt Kopf + `peek`-Inhalt, mindestens so hoch (px, = `--veit-dock-peek-min` 6rem) … */
export const VEIT_DOCK_PEEK_MIN_PX = 96;
/** … und höchstens so hoch (px, = `--veit-dock-peek-max` 10.5rem). */
export const VEIT_DOCK_PEEK_MAX_PX = 168;
/** half: Anteil der Höhe der Fläche (= `--veit-dock-half`). */
export const VEIT_DOCK_HALF_RATIO = 0.5;
/** Seitendock auf `medium` / `wide` und eingeklappte Leiste (px, = `--veit-dock-medium|wide|rail`). */
export const VEIT_DOCK_MEDIUM_PX = 336;
export const VEIT_DOCK_WIDE_PX = 380;
export const VEIT_DOCK_RAIL_PX = 56;

/** Ziehen am Kopf beginnt erst nach dieser Strecke (px); darunter bleibt es ein Tippen (Knöpfe im Kopf). */
export const VEIT_DOCK_DRAG_SLOP_PX = 6;
/** Schneller Wurf beim Loslassen (px/ms): springt einen Rastpunkt in Wurfrichtung statt zum nächsten. */
export const VEIT_DOCK_FLING_PX_PER_MS = 0.5;
/** Animation zum Rastpunkt (ms); ohne Animation bei `prefers-reduced-motion`. */
export const VEIT_DOCK_SNAP_MS = 240;

export type VeitDockSnapHeights = Record<VeitDockSnap, number>;

/**
 * Höhen der drei Rastpunkte für eine Fläche der Höhe `container` (px). `peekContent` ist die gemessene natürliche
 * Höhe von Griff, Kopf und `peek`-Inhalt; peek wird darauf zwischen 96 und 168 px begrenzt. Bei sehr niedrigen
 * Flächen bleiben die Rastpunkte aufsteigend (half ≥ peek, full ≥ half).
 */
export function veitDockSnapHeights(container: number, peekContent: number): VeitDockSnapHeights {
  const full = Math.max(0, Math.round(container));
  const peek = Math.min(full, Math.round(Math.min(VEIT_DOCK_PEEK_MAX_PX, Math.max(VEIT_DOCK_PEEK_MIN_PX, peekContent))));
  const half = Math.min(full, Math.max(peek, Math.round(full * VEIT_DOCK_HALF_RATIO)));
  return { peek, half, full };
}

/** Nächster Rastpunkt in Richtung `dir` (+1 höher, −1 niedriger), am Ende bleibt er stehen. */
export function veitDockSnapStep(snap: VeitDockSnap, dir: 1 | -1): VeitDockSnap {
  const i = VEIT_DOCK_SNAPS.indexOf(snap) + dir;
  return VEIT_DOCK_SNAPS[Math.max(0, Math.min(VEIT_DOCK_SNAPS.length - 1, i))] ?? snap;
}

/** Tippen auf den Griff: peek → half → full → peek. */
export function veitDockSnapCycle(snap: VeitDockSnap): VeitDockSnap {
  return snap === 'peek' ? 'half' : snap === 'half' ? 'full' : 'peek';
}

/** Ziehhöhe auf den erlaubten Bereich (peek … full) begrenzen. */
export function clampVeitDockHeight(heights: VeitDockSnapHeights, height: number): number {
  return Math.min(heights.full, Math.max(heights.peek, height));
}

/**
 * Rastpunkt beim Loslassen. `velocity` ist die Geschwindigkeit der Höhe in px/ms (positiv = nach oben gezogen).
 * Schneller Wurf: der nächste Rastpunkt in Wurfrichtung (vom Startpunkt `from` aus mindestens einer). Sonst der
 * Rastpunkt, dessen Höhe am nächsten liegt.
 */
export function resolveVeitDockRelease(
  heights: VeitDockSnapHeights,
  height: number,
  velocity: number,
  from: VeitDockSnap,
): VeitDockSnap {
  if (Math.abs(velocity) >= VEIT_DOCK_FLING_PX_PER_MS) {
    const dir: 1 | -1 = velocity > 0 ? 1 : -1;
    // Erster Rastpunkt jenseits der aktuellen Höhe in Wurfrichtung, mindestens einer weiter als `from`.
    const ordered = dir > 0 ? VEIT_DOCK_SNAPS : [...VEIT_DOCK_SNAPS].reverse();
    const beyond = ordered.find((s) => (dir > 0 ? heights[s] > height + 1 : heights[s] < height - 1));
    const step = veitDockSnapStep(from, dir);
    if (beyond == null) return step;
    const rank = (s: VeitDockSnap) => VEIT_DOCK_SNAPS.indexOf(s);
    return dir > 0 ? (rank(beyond) > rank(step) ? beyond : step) : rank(beyond) < rank(step) ? beyond : step;
  }
  let best: VeitDockSnap = from;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const snap of VEIT_DOCK_SNAPS) {
    const d = Math.abs(heights[snap] - height);
    if (d < bestDistance - 0.5) {
      best = snap;
      bestDistance = d;
    }
  }
  return best;
}

/** Tastatur am Griff: ↑/Bild↑ höher, ↓/Bild↓ niedriger, Pos1 peek, Ende full. `null` = keine Taste des Griffs. */
export function veitDockSnapForKey(snap: VeitDockSnap, key: string): VeitDockSnap | null {
  switch (key) {
    case 'ArrowUp':
    case 'PageUp':
      return veitDockSnapStep(snap, 1);
    case 'ArrowDown':
    case 'PageDown':
      return veitDockSnapStep(snap, -1);
    case 'Home':
      return 'peek';
    case 'End':
      return 'full';
    default:
      return null;
  }
}

/** Verdeckter Rand einer Fläche in px (CSS-Reihenfolge wie `padding`). */
export type VeitDockInset = { top: number; right: number; bottom: number; left: number };

export const VEIT_DOCK_INSET_NONE: VeitDockInset = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

/**
 * Was ein Panel von der Fläche verdeckt: Sheet unten mit seiner Höhe, Seitendock links/rechts mit seiner Breite
 * (inklusive Abstand zum Rand bei schwebendem Dock). `start`/`end` folgen der Schreibrichtung (`rtl` tauscht).
 */
export function veitDockInsetFor(input: {
  placement: VeitDockPlacement;
  side: VeitDockSide;
  /** Sheet: sichtbare Höhe; Seitendock: belegte Breite (Panel + Abstand zum Rand). */
  extent: number;
  rtl?: boolean;
}): VeitDockInset {
  const extent = Math.max(0, Math.round(input.extent));
  if (input.placement === 'sheet') return { ...VEIT_DOCK_INSET_NONE, bottom: extent };
  const left = (input.side === 'start') !== Boolean(input.rtl);
  return left ? { ...VEIT_DOCK_INSET_NONE, left: extent } : { ...VEIT_DOCK_INSET_NONE, right: extent };
}

/** Mehrere Panels: je Seite der größte verdeckte Rand. */
export function mergeVeitDockInsets(insets: Iterable<VeitDockInset>): VeitDockInset {
  const out = { ...VEIT_DOCK_INSET_NONE };
  for (const inset of insets) {
    out.top = Math.max(out.top, inset.top);
    out.right = Math.max(out.right, inset.right);
    out.bottom = Math.max(out.bottom, inset.bottom);
    out.left = Math.max(out.left, inset.left);
  }
  return out;
}

export function sameVeitDockInset(a: VeitDockInset, b: VeitDockInset): boolean {
  return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;
}

/** Texte von `VeitDockPanel` (Screenreader und Tooltips). */
export type VeitDockTexts = {
  back: string;
  /** Griff, wenn er das Sheet vergrößert bzw. die Leiste aufklappt. */
  expand: string;
  /** Griff bei `full` bzw. Einklappen des Seitendocks zur Leiste. */
  collapse: string;
  close: string;
  /** Rollenbeschreibung des Griffs (`aria-roledescription`). */
  handle: string;
  /** Rastpunkte für `aria-valuetext` des Griffs. */
  peek: string;
  half: string;
  full: string;
};

export type VeitDockLocale = 'de' | 'en';

export const veitDockTexts: Record<VeitDockLocale, VeitDockTexts> = {
  de: {
    back: 'Zurück',
    expand: 'Aufklappen',
    collapse: 'Einklappen',
    close: 'Schließen',
    handle: 'Ziehgriff',
    peek: 'eingeklappt',
    half: 'halb geöffnet',
    full: 'ganz geöffnet',
  },
  en: {
    back: 'Back',
    expand: 'Expand',
    collapse: 'Collapse',
    close: 'Close',
    handle: 'Drag handle',
    peek: 'collapsed',
    half: 'half open',
    full: 'fully open',
  },
};

export function veitDockTextsFor(locale: string | undefined): VeitDockTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitDockTexts.de : veitDockTexts.en;
}
