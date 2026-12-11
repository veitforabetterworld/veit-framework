/**
 * Gesten auf einer Fläche (Bauplan, Whiteboard, Schnitt mit Griffen) ohne React und ohne DOM.
 * `useVeitCanvasGestures` bindet nur Pointer-Events an {@link stepVeitCanvasGesture}; alle Entscheidungen
 * (Tippen, Halten, Ziehen, Schieben, Zoomen) fallen hier und sind in `veitCanvasGestures.test.ts` geprüft.
 *
 * Regeln (Touch-Vertrag): Touch – ein Finger schiebt immer die Ansicht, Halten hebt ein Ziel an, danach zieht es;
 * zwei Finger zoomen und schieben. Maus/Stift wirken direkt (Ziehen ab wenigen Pixeln). `handles`: nur Griffe
 * fangen, die Fläche gibt Scrollen an den Browser zurück.
 *
 * Diese Datei importiert nichts zur Laufzeit (Node-Tests laden sie direkt); die Schwellen kommen aus `constants.ts`.
 */

export type VeitPoint = { x: number; y: number };

/** Ansicht: Bildschirm = Welt × `zoom` + (`x`, `y`). */
export type VeitCanvasView = { x: number; y: number; zoom: number };

export type VeitPointerKind = 'mouse' | 'pen' | 'touch';

/** `surface`: die Fläche fängt alles (`touch-action: none`). `handles`: nur Griffe fangen, die Fläche ist `pan-y`. */
export type VeitCanvasGestureMode = 'surface' | 'handles';

export type VeitCanvasThresholds = {
  /** Touch: Haltezeit bis zum Anheben (ms). */
  holdMs: number;
  /** Touch: erlaubte Bewegung (px) beim Halten und vor dem Ziehen. */
  touchTolerancePx: number;
  /** Maus/Stift: Bewegung (px), ab der gezogen statt geklickt wird. */
  pointerDragPx: number;
};

export type VeitCanvasGestureContext = {
  view: VeitCanvasView;
  mode: VeitCanvasGestureMode;
  minZoom: number;
  maxZoom: number;
  thresholds: VeitCanvasThresholds;
};

type Tracked = { id: number; start: VeitPoint; cur: VeitPoint };

export type VeitCanvasGestureState<T> =
  | { kind: 'idle' }
  | {
      kind: 'pending';
      id: number;
      pointer: VeitPointerKind;
      start: VeitPoint;
      cur: VeitPoint;
      target: T | null;
      additive: boolean;
    }
  | { kind: 'lifted'; id: number; start: VeitPoint; cur: VeitPoint; target: T; additive: boolean }
  | { kind: 'dragging'; id: number; pointer: VeitPointerKind; start: VeitPoint; target: T; lifted: boolean }
  | { kind: 'panning'; id: number; pointer: VeitPointerKind; start: VeitPoint; cur: VeitPoint; startView: VeitCanvasView }
  | { kind: 'pinching'; a: Tracked; b: Tracked; startView: VeitCanvasView }
  /** Zeiger gehört dem Browser (Scrollen) oder einer anderen Geste; bis zum Loslassen nichts tun. */
  | { kind: 'ignored'; id: number };

export type VeitCanvasGestureEvent<T> =
  | {
      type: 'down';
      id: number;
      pointer: VeitPointerKind;
      point: VeitPoint;
      /** `0` = Haupttaste/Finger; andere Tasten werden ignoriert (Rechtsklick läuft über `contextmenu`). */
      button: number;
      /** Umschalt/Strg/Cmd gedrückt oder Mehrfachauswahl an. */
      additive: boolean;
      /** Ergebnis von `hitTest` an dieser Stelle. */
      target: T | null;
    }
  | { type: 'move'; id: number; point: VeitPoint }
  | { type: 'up'; id: number; point: VeitPoint }
  | { type: 'cancel'; id: number }
  /** Haltezeit abgelaufen (Timer des Hooks). */
  | { type: 'hold'; id: number };

export type VeitCanvasGestureEffect<T> =
  | { type: 'capture'; id: number }
  | { type: 'startHold'; id: number }
  | { type: 'clearHold' }
  | { type: 'lift'; target: T }
  | { type: 'tap'; target: T | null; point: VeitPoint; additive: boolean; pointer: VeitPointerKind }
  | { type: 'dragStart'; target: T; start: VeitPoint; pointer: VeitPointerKind }
  | { type: 'drag'; target: T; start: VeitPoint; point: VeitPoint; pointer: VeitPointerKind }
  | {
      type: 'dragEnd';
      target: T;
      start: VeitPoint;
      point: VeitPoint;
      pointer: VeitPointerKind;
      cancelled: boolean;
    }
  | { type: 'view'; view: VeitCanvasView };

export type VeitCanvasGestureStep<T> = {
  state: VeitCanvasGestureState<T>;
  effects: VeitCanvasGestureEffect<T>[];
};

export const VEIT_CANVAS_GESTURE_IDLE: VeitCanvasGestureState<never> = { kind: 'idle' };

export function veitDistance(a: VeitPoint, b: VeitPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function veitClampZoom(zoom: number, minZoom: number, maxZoom: number): number {
  return Math.min(maxZoom, Math.max(minZoom, zoom));
}

export function veitToScreen(view: VeitCanvasView, world: VeitPoint): VeitPoint {
  return { x: world.x * view.zoom + view.x, y: world.y * view.zoom + view.y };
}

export function veitToWorld(view: VeitCanvasView, screen: VeitPoint): VeitPoint {
  return { x: (screen.x - view.x) / view.zoom, y: (screen.y - view.y) / view.zoom };
}

/** Ansicht folgt dem Finger: der Weltpunkt unter `start` liegt danach unter `point`. */
export function veitPanView(startView: VeitCanvasView, start: VeitPoint, point: VeitPoint): VeitCanvasView {
  return { x: startView.x + point.x - start.x, y: startView.y + point.y - start.y, zoom: startView.zoom };
}

/** Zoom um einen Bildschirmpunkt: der Weltpunkt dort bleibt stehen. */
export function veitZoomViewAt(
  view: VeitCanvasView,
  point: VeitPoint,
  factor: number,
  minZoom: number,
  maxZoom: number,
): VeitCanvasView {
  const zoom = veitClampZoom(view.zoom * factor, minZoom, maxZoom);
  const world = veitToWorld(view, point);
  return { x: point.x - world.x * zoom, y: point.y - world.y * zoom, zoom };
}

/**
 * Zwei Finger: Zoom aus dem Abstandsverhältnis, Verschieben aus der Mitte. Der Weltpunkt unter der Startmitte liegt
 * danach unter der aktuellen Mitte.
 */
export function veitPinchView(
  startView: VeitCanvasView,
  a0: VeitPoint,
  b0: VeitPoint,
  a1: VeitPoint,
  b1: VeitPoint,
  minZoom: number,
  maxZoom: number,
): VeitCanvasView {
  const d0 = veitDistance(a0, b0);
  const d1 = veitDistance(a1, b1);
  const scale = d0 > 0 ? d1 / d0 : 1;
  const zoom = veitClampZoom(startView.zoom * scale, minZoom, maxZoom);
  const c0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
  const c1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
  const world = veitToWorld(startView, c0);
  return { x: c1.x - world.x * zoom, y: c1.y - world.y * zoom, zoom };
}

/** Mausrad/Trackpad: Faktor aus `deltaY` (Zeilen-Modus = 16 px je Zeile). Nach oben (negativ) vergrößert. */
export function veitWheelZoomFactor(deltaY: number, deltaMode: number, zoomPerPx: number): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-px * zoomPerPx);
}

/**
 * Rand-Schwenk beim Ziehen: Verschiebung der Ansicht (px) für ein Bild. Je tiefer der Zeiger im Rand (oder darüber
 * hinaus), desto schneller; außerhalb des Randes `{0, 0}`. Positiv schiebt den Inhalt nach rechts/unten, also
 * kommt am linken/oberen Rand mehr Fläche ins Bild.
 */
export function veitEdgePanStep(
  point: VeitPoint,
  size: { width: number; height: number },
  edgePx: number,
  speedPx: number,
): VeitPoint {
  const axis = (pos: number, length: number): number => {
    if (length <= edgePx * 2) return 0;
    if (pos < edgePx) return (speedPx * Math.min(edgePx, edgePx - pos)) / edgePx;
    if (pos > length - edgePx) return (-speedPx * Math.min(edgePx, pos - (length - edgePx))) / edgePx;
    return 0;
  };
  return { x: axis(point.x, size.width), y: axis(point.y, size.height) };
}

function directPointer(pointer: VeitPointerKind, mode: VeitCanvasGestureMode): boolean {
  // In `handles` haben die Griffe `touch-action: none`; dort ist auch der Finger direkt.
  return pointer !== 'touch' || mode === 'handles';
}

/** Läuft für diesen wartenden Zeiger ein Halte-Timer? */
function holdArmed(pointer: VeitPointerKind, target: unknown, mode: VeitCanvasGestureMode): boolean {
  return pointer === 'touch' && mode === 'surface' && target !== null;
}

function toPinch<T>(
  first: { id: number; cur: VeitPoint },
  id: number,
  point: VeitPoint,
  view: VeitCanvasView,
): VeitCanvasGestureState<T> {
  return {
    kind: 'pinching',
    a: { id: first.id, start: first.cur, cur: first.cur },
    b: { id, start: point, cur: point },
    startView: view,
  };
}

/**
 * Ein Schritt des Zustandsautomaten. Rein: gleiche Eingabe, gleiche Ausgabe; der Hook führt die Effekte aus
 * (Pointer fangen, Timer, Rückrufe). Punkte sind Bildschirmpunkte relativ zur Fläche.
 */
export function stepVeitCanvasGesture<T>(
  state: VeitCanvasGestureState<T>,
  event: VeitCanvasGestureEvent<T>,
  ctx: VeitCanvasGestureContext,
): VeitCanvasGestureStep<T> {
  const same = (effects: VeitCanvasGestureEffect<T>[] = []): VeitCanvasGestureStep<T> => ({ state, effects });
  const idle: VeitCanvasGestureState<T> = { kind: 'idle' };
  const { thresholds, mode } = ctx;

  switch (event.type) {
    case 'down': {
      if (state.kind === 'idle') {
        if (event.button !== 0) return same();
        const pending: VeitCanvasGestureState<T> = {
          kind: 'pending',
          id: event.id,
          pointer: event.pointer,
          start: event.point,
          cur: event.point,
          target: event.target,
          additive: event.additive,
        };
        const effects: VeitCanvasGestureEffect<T>[] = [];
        // `handles`: ohne Griff bleibt der Zeiger beim Browser (Scrollen); nur ein Tippen wird gemeldet.
        if (mode === 'surface' || event.target !== null) effects.push({ type: 'capture', id: event.id });
        if (holdArmed(event.pointer, event.target, mode)) {
          effects.push({ type: 'startHold', id: event.id });
        }
        return { state: pending, effects };
      }
      // Zweiter Finger auf der Fläche: zoomen statt Anheben/Schieben.
      if (event.pointer !== 'touch' || mode !== 'surface') return same();
      if (state.kind === 'pending' && state.pointer === 'touch') {
        return {
          state: toPinch(state, event.id, event.point, ctx.view),
          effects: [{ type: 'clearHold' }, { type: 'capture', id: event.id }],
        };
      }
      if (state.kind === 'lifted') {
        return {
          state: toPinch(state, event.id, event.point, ctx.view),
          effects: [{ type: 'capture', id: event.id }],
        };
      }
      if (state.kind === 'panning' && state.pointer === 'touch') {
        return { state: toPinch(state, event.id, event.point, ctx.view), effects: [{ type: 'capture', id: event.id }] };
      }
      return same();
    }

    case 'move': {
      if (state.kind === 'pending' && state.id === event.id) {
        const moved = veitDistance(state.start, event.point);
        const direct = directPointer(state.pointer, mode);
        const limit = direct && state.pointer !== 'touch' ? thresholds.pointerDragPx : thresholds.touchTolerancePx;
        if (moved <= limit) return { state: { ...state, cur: event.point }, effects: [] };
        if (direct && state.target !== null) {
          return {
            state: { kind: 'dragging', id: state.id, pointer: state.pointer, start: state.start, target: state.target, lifted: false },
            effects: [
              { type: 'dragStart', target: state.target, start: state.start, pointer: state.pointer },
              { type: 'drag', target: state.target, start: state.start, point: event.point, pointer: state.pointer },
            ],
          };
        }
        if (mode === 'handles') return { state: { kind: 'ignored', id: state.id }, effects: [] };
        // Fläche: Touch schiebt immer (auch über einem Ziel), Maus/Stift auf leerer Fläche ebenso.
        const startView = ctx.view;
        return {
          state: { kind: 'panning', id: state.id, pointer: state.pointer, start: state.start, cur: event.point, startView },
          effects: [
            ...(holdArmed(state.pointer, state.target, mode) ? [{ type: 'clearHold' } as const] : []),
            { type: 'view', view: veitPanView(startView, state.start, event.point) },
          ],
        };
      }
      if (state.kind === 'lifted' && state.id === event.id) {
        if (veitDistance(state.start, event.point) <= thresholds.touchTolerancePx) {
          return { state: { ...state, cur: event.point }, effects: [] };
        }
        return {
          state: { kind: 'dragging', id: state.id, pointer: 'touch', start: state.start, target: state.target, lifted: true },
          effects: [
            { type: 'dragStart', target: state.target, start: state.start, pointer: 'touch' },
            { type: 'drag', target: state.target, start: state.start, point: event.point, pointer: 'touch' },
          ],
        };
      }
      if (state.kind === 'dragging' && state.id === event.id) {
        return same([{ type: 'drag', target: state.target, start: state.start, point: event.point, pointer: state.pointer }]);
      }
      if (state.kind === 'panning' && state.id === event.id) {
        return {
          state: { ...state, cur: event.point },
          effects: [{ type: 'view', view: veitPanView(state.startView, state.start, event.point) }],
        };
      }
      if (state.kind === 'pinching' && (state.a.id === event.id || state.b.id === event.id)) {
        const a = state.a.id === event.id ? { ...state.a, cur: event.point } : state.a;
        const b = state.b.id === event.id ? { ...state.b, cur: event.point } : state.b;
        const view = veitPinchView(state.startView, a.start, b.start, a.cur, b.cur, ctx.minZoom, ctx.maxZoom);
        return { state: { ...state, a, b }, effects: [{ type: 'view', view }] };
      }
      return same();
    }

    case 'up':
    case 'cancel': {
      const cancelled = event.type === 'cancel';
      const point = event.type === 'up' ? event.point : null;
      if (state.kind === 'pending' && state.id === event.id) {
        const effects: VeitCanvasGestureEffect<T>[] = holdArmed(state.pointer, state.target, mode) ? [{ type: 'clearHold' }] : [];
        if (!cancelled) {
          effects.push({ type: 'tap', target: state.target, point: state.start, additive: state.additive, pointer: state.pointer });
        }
        return { state: idle, effects };
      }
      if (state.kind === 'lifted' && state.id === event.id) {
        // Angehoben, aber nicht bewegt: wie Antippen (wählt das Ziel).
        const effects: VeitCanvasGestureEffect<T>[] = cancelled
          ? []
          : [{ type: 'tap', target: state.target, point: state.start, additive: state.additive, pointer: 'touch' }];
        return { state: idle, effects };
      }
      if (state.kind === 'dragging' && state.id === event.id) {
        return {
          state: idle,
          effects: [
            {
              type: 'dragEnd',
              target: state.target,
              start: state.start,
              point: point ?? state.start,
              pointer: state.pointer,
              cancelled,
            },
          ],
        };
      }
      if ((state.kind === 'panning' || state.kind === 'ignored') && state.id === event.id) return { state: idle, effects: [] };
      if (state.kind === 'pinching' && (state.a.id === event.id || state.b.id === event.id)) {
        // Ein Finger bleibt: von seiner Stelle aus weiter schieben.
        const rest = state.a.id === event.id ? state.b : state.a;
        return {
          state: { kind: 'panning', id: rest.id, pointer: 'touch', start: rest.cur, cur: rest.cur, startView: ctx.view },
          effects: [],
        };
      }
      return same();
    }

    case 'hold': {
      if (state.kind !== 'pending' || state.id !== event.id || state.target === null) return same();
      if (state.pointer !== 'touch' || mode !== 'surface') return same();
      return {
        state: { kind: 'lifted', id: state.id, start: state.start, cur: state.cur, target: state.target, additive: state.additive },
        effects: [{ type: 'lift', target: state.target }],
      };
    }
  }
}

/** Angehobenes Ziel (Touch nach dem Halten, auch während es gezogen wird), sonst `null`. */
export function veitCanvasLiftedTarget<T>(state: VeitCanvasGestureState<T>): T | null {
  if (state.kind === 'lifted') return state.target;
  if (state.kind === 'dragging' && state.lifted) return state.target;
  return null;
}

/** Gezogenes Ziel, sonst `null`. */
export function veitCanvasDraggingTarget<T>(state: VeitCanvasGestureState<T>): T | null {
  return state.kind === 'dragging' ? state.target : null;
}

/**
 * Ob die Fläche `touch-action: none` bekommen darf: nur in `surface` und nur, wenn kein Vorfahre tatsächlich scrollt.
 * Sonst würde die Fläche das Scrollen der Seite blockieren (Fehlerklasse „touch-none im Scroll-Container“).
 */
export function veitCanvasTouchAction(mode: VeitCanvasGestureMode, insideScroller: boolean): 'none' | 'pan-y' {
  return mode === 'surface' && !insideScroller ? 'none' : 'pan-y';
}

/** Scrollt dieses Element wirklich (Überlauf erlaubt und Inhalt größer)? */
export function veitIsScrolling(box: {
  overflowX: string;
  overflowY: string;
  scrollWidth: number;
  scrollHeight: number;
  clientWidth: number;
  clientHeight: number;
}): boolean {
  const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';
  return (
    (scrolls(box.overflowY) && box.scrollHeight > box.clientHeight + 1) ||
    (scrolls(box.overflowX) && box.scrollWidth > box.clientWidth + 1)
  );
}
