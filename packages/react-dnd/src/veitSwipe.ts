/**
 * Waagrechtes Wischen zum Nachbarn (vor/zurück) ohne React und ohne DOM. `useVeitSwipe` bindet nur Pointer-Events
 * an {@link stepVeitSwipe}; Richtung, Gummiband und Weiterschalten sind hier entschieden und in `veitSwipe.test.ts`
 * geprüft. Senkrechtes Scrollen hat Vorrang: erst wenn die Bewegung klar waagrecht ist, folgt der Inhalt.
 *
 * Diese Datei importiert nichts zur Laufzeit (Node-Tests laden sie direkt); die Schwellen kommen aus `constants.ts`.
 */

export type VeitSwipeThresholds = {
  /** Bewegung (px), nach der die Richtung entschieden wird. */
  slopPx: number;
  /** Waagrecht nur, wenn |dx| > ratio × |dy|. */
  axisRatio: number;
  /** Strecke zum Weiterschalten (px) … */
  commitPx: number;
  /** … höchstens dieser Anteil der Breite. */
  commitRatio: number;
  /** Schneller Wisch (px/ms) … */
  flingPxPerMs: number;
  /** … schaltet schon ab dieser Strecke (px). */
  flingMinPx: number;
  /** Ohne Nachbarn folgt der Inhalt nur zu diesem Anteil. */
  resistance: number;
};

export type VeitSwipeContext = {
  canPrev: boolean;
  canNext: boolean;
  /** Breite der Fläche (px); `0`, wenn unbekannt. */
  width: number;
  thresholds: VeitSwipeThresholds;
};

type Sample = { x: number; t: number };

export type VeitSwipeState =
  | { kind: 'idle' }
  | { kind: 'pending'; id: number; x: number; y: number }
  /** Waagrecht entschieden: `origin` ist die Stelle der Entscheidung, damit der Inhalt nicht springt. */
  | { kind: 'tracking'; id: number; origin: number; prev: Sample; last: Sample }
  /** Senkrecht oder zweiter Finger: der Browser scrollt, bis zum Loslassen nichts tun. */
  | { kind: 'ignored'; id: number };

export type VeitSwipeEvent =
  | { type: 'down'; id: number; x: number; y: number; t: number }
  | { type: 'move'; id: number; x: number; y: number; t: number }
  | { type: 'up'; id: number; x: number; y: number; t: number }
  | { type: 'cancel'; id: number };

export type VeitSwipeResult = 'prev' | 'next';

export type VeitSwipeStep = {
  state: VeitSwipeState;
  /** Verschiebung des Inhalts (px), positiv = nach rechts. */
  offset: number;
  /** Beim Loslassen: weiterschalten (`prev`/`next`) oder zurückfedern (`null`). Sonst `undefined`. */
  result?: VeitSwipeResult | null;
  /** Waagrecht entschieden (Hook fängt den Zeiger und unterdrückt den Klick danach). */
  captured?: boolean;
};

export const VEIT_SWIPE_IDLE: VeitSwipeState = { kind: 'idle' };

/** Richtung nach der ersten Bewegung: `none` (noch zu wenig), `horizontal` oder `vertical` (Gleichstand: Scrollen). */
export function resolveVeitSwipeAxis(
  dx: number,
  dy: number,
  thresholds: Pick<VeitSwipeThresholds, 'slopPx' | 'axisRatio'>,
): 'none' | 'horizontal' | 'vertical' {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < thresholds.slopPx) return 'none';
  return ax >= thresholds.slopPx && ax > thresholds.axisRatio * ay ? 'horizontal' : 'vertical';
}

/** Inhalt folgt dem Finger; in eine Richtung ohne Nachbarn nur gedämpft (Gummiband). */
export function veitSwipeOffset(dx: number, canPrev: boolean, canNext: boolean, resistance: number): number {
  if (dx > 0 && !canPrev) return dx * resistance;
  if (dx < 0 && !canNext) return dx * resistance;
  return dx;
}

/** Beim Loslassen: genug Strecke oder schneller Wisch in eine Richtung mit Nachbarn → weiterschalten. */
export function resolveVeitSwipeRelease({
  dx,
  velocity,
  width,
  canPrev,
  canNext,
  thresholds,
}: {
  dx: number;
  /** px/ms, positiv = nach rechts. */
  velocity: number;
  width: number;
  canPrev: boolean;
  canNext: boolean;
  thresholds: VeitSwipeThresholds;
}): VeitSwipeResult | null {
  if (dx === 0) return null;
  const commit = width > 0 ? Math.min(thresholds.commitPx, width * thresholds.commitRatio) : thresholds.commitPx;
  const far = Math.abs(dx) >= commit;
  const fling =
    Math.abs(velocity) >= thresholds.flingPxPerMs &&
    Math.abs(dx) >= thresholds.flingMinPx &&
    Math.sign(velocity) === Math.sign(dx);
  if (!far && !fling) return null;
  if (dx > 0) return canPrev ? 'prev' : null;
  return canNext ? 'next' : null;
}

function velocityOf(prev: Sample, last: Sample): number {
  const dt = last.t - prev.t;
  return dt > 0 ? (last.x - prev.x) / dt : 0;
}

/** Ein Schritt des Automaten. Ein zweiter Finger bricht ab (federt zurück). */
export function stepVeitSwipe(state: VeitSwipeState, event: VeitSwipeEvent, ctx: VeitSwipeContext): VeitSwipeStep {
  const { thresholds } = ctx;
  const idle: VeitSwipeState = { kind: 'idle' };
  const offsetOf = (s: VeitSwipeState): number =>
    s.kind === 'tracking' ? veitSwipeOffset(s.last.x - s.origin, ctx.canPrev, ctx.canNext, thresholds.resistance) : 0;

  switch (event.type) {
    case 'down': {
      if (state.kind === 'idle') return { state: { kind: 'pending', id: event.id, x: event.x, y: event.y }, offset: 0 };
      // Weiterer Finger: kein Wischen mehr (Zoom/Scrollen gehören dem Browser).
      if (state.kind === 'tracking') return { state: { kind: 'ignored', id: state.id }, offset: 0, result: null };
      return { state: { kind: 'ignored', id: state.id }, offset: 0 };
    }
    case 'move': {
      if (state.kind === 'pending' && state.id === event.id) {
        const axis = resolveVeitSwipeAxis(event.x - state.x, event.y - state.y, thresholds);
        if (axis === 'none') return { state, offset: 0 };
        if (axis === 'vertical') return { state: { kind: 'ignored', id: state.id }, offset: 0 };
        const sample = { x: event.x, t: event.t };
        return {
          state: { kind: 'tracking', id: state.id, origin: event.x, prev: sample, last: sample },
          offset: 0,
          captured: true,
        };
      }
      if (state.kind === 'tracking' && state.id === event.id) {
        const next: VeitSwipeState = { ...state, prev: state.last, last: { x: event.x, t: event.t } };
        return { state: next, offset: offsetOf(next) };
      }
      return { state, offset: offsetOf(state) };
    }
    case 'up': {
      if (state.kind === 'tracking' && state.id === event.id) {
        const last = event.t > state.last.t ? { x: event.x, t: event.t } : state.last;
        const prev = event.t > state.last.t ? state.last : state.prev;
        const result = resolveVeitSwipeRelease({
          dx: last.x - state.origin,
          velocity: velocityOf(prev, last),
          width: ctx.width,
          canPrev: ctx.canPrev,
          canNext: ctx.canNext,
          thresholds,
        });
        return { state: idle, offset: 0, result };
      }
      if ('id' in state && state.id === event.id) return { state: idle, offset: 0 };
      return { state, offset: offsetOf(state) };
    }
    case 'cancel': {
      if (state.kind === 'tracking' && state.id === event.id) return { state: idle, offset: 0, result: null };
      if ('id' in state && state.id === event.id) return { state: idle, offset: 0 };
      return { state, offset: offsetOf(state) };
    }
  }
}
