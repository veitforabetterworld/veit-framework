import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

import {
  VEIT_DND_TOUCH_DELAY_MS,
  VEIT_DND_TOUCH_TOLERANCE_PX,
  VEIT_GESTURE_EDGE_PX,
  VEIT_GESTURE_EDGE_SPEED_PX,
  VEIT_GESTURE_MAX_ZOOM,
  VEIT_GESTURE_MIN_ZOOM,
  VEIT_GESTURE_POINTER_DRAG_PX,
  VEIT_GESTURE_WHEEL_ZOOM_PER_PX,
} from './constants.js';
import {
  stepVeitCanvasGesture,
  veitCanvasDraggingTarget,
  veitCanvasLiftedTarget,
  veitCanvasTouchAction,
  veitEdgePanStep,
  veitIsScrolling,
  veitToScreen,
  veitToWorld,
  veitWheelZoomFactor,
  veitZoomViewAt,
  type VeitCanvasGestureContext,
  type VeitCanvasGestureEffect,
  type VeitCanvasGestureEvent,
  type VeitCanvasGestureMode,
  type VeitCanvasGestureState,
  type VeitCanvasThresholds,
  type VeitCanvasView,
  type VeitPoint,
  type VeitPointerKind,
} from './veitCanvasGestures.js';

const THRESHOLDS: VeitCanvasThresholds = {
  holdMs: VEIT_DND_TOUCH_DELAY_MS,
  touchTolerancePx: VEIT_DND_TOUCH_TOLERANCE_PX,
  pointerDragPx: VEIT_GESTURE_POINTER_DRAG_PX,
};

/** Klasse für Griffe in `mode="handles"`: nur sie fangen den Finger, die Fläche scrollt weiter. */
export const VEIT_GESTURE_HANDLE_CLASS = 'touch-none';

export type VeitCanvasPointInfo = {
  /** Weltpunkt (Koordinaten des Hosts). */
  point: VeitPoint;
  /** Bildschirmpunkt relativ zur Fläche. */
  screen: VeitPoint;
  pointerType: VeitPointerKind;
};

export type VeitCanvasTapInfo = VeitCanvasPointInfo & {
  /** Umschalt/Strg/Cmd oder `multiSelect`: zur Auswahl hinzufügen/entfernen statt ersetzen. */
  additive: boolean;
};

export type VeitCanvasDragInfo = VeitCanvasPointInfo & {
  /** Weltpunkt beim Aufsetzen. */
  start: VeitPoint;
  /** `point − start` in Weltkoordinaten (Rand-Schwenk eingerechnet). */
  delta: VeitPoint;
};

export type VeitCanvasDragEndInfo = VeitCanvasDragInfo & {
  /** Vom Browser abgebrochen (z. B. Anruf, Fenster verloren): Host setzt zurück. */
  cancelled: boolean;
};

export type UseVeitCanvasGesturesOptions<T> = {
  /** Die Fläche (bekommt `bind`). */
  ref: RefObject<HTMLElement | null>;
  /** Aktuelle Ansicht (kontrolliert). */
  view: VeitCanvasView;
  onViewChange?: (view: VeitCanvasView) => void;
  /** Ziel an einem Punkt (Knoten, Anschluss, Griff …) oder `null` für leere Fläche. */
  hitTest?: (point: VeitPoint, screen: VeitPoint, pointerType: VeitPointerKind) => T | null;
  /** Antippen/Klick: Ziel wählen, `null` hebt die Auswahl auf. */
  onTap?: (target: T | null, info: VeitCanvasTapInfo) => void;
  onDragStart?: (target: T, info: VeitCanvasDragInfo) => void;
  onDrag?: (target: T, info: VeitCanvasDragInfo) => void;
  onDragEnd?: (target: T, info: VeitCanvasDragEndInfo) => void;
  /** Rechtsklick oder Doppelklick (Maus/Stift), z. B. „Teil hinzufügen“ an der Stelle. */
  onContext?: (target: T | null, info: VeitCanvasPointInfo) => void;
  minZoom?: number;
  maxZoom?: number;
  /** Mehrfachauswahl an: jedes Tippen ist additiv. */
  multiSelect?: boolean;
  /** `surface` (Standard): Fläche fängt alles. `handles`: Fläche scrollt (`pan-y`), nur Griffe fangen. */
  mode?: VeitCanvasGestureMode;
};

export type VeitCanvasGestureBind = {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
  onDoubleClick: (event: ReactMouseEvent<HTMLElement>) => void;
  /** `surface`: `touch-none select-none` (im Scroll-Container `touch-pan-y`); `handles`: `touch-pan-y`. */
  className: string;
};

export type UseVeitCanvasGesturesResult<T> = {
  bind: VeitCanvasGestureBind;
  /** Ziel, das gerade gezogen wird. */
  dragging: T | null;
  /** Ziel, das per Touch angehoben ist (nach dem Halten, auch während es gezogen wird). */
  lifted: T | null;
  toScreen: (world: VeitPoint) => VeitPoint;
  toWorld: (screen: VeitPoint) => VeitPoint;
};

function pointerKind(type: string): VeitPointerKind {
  return type === 'touch' || type === 'pen' ? type : 'mouse';
}

/** Nächster Vorfahre, der tatsächlich scrollt (oder `null`). */
function scrollingAncestor(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (
      veitIsScrolling({
        overflowX: style.overflowX,
        overflowY: style.overflowY,
        scrollWidth: node.scrollWidth,
        scrollHeight: node.scrollHeight,
        clientWidth: node.clientWidth,
        clientHeight: node.clientHeight,
      })
    ) {
      return node;
    }
  }
  return null;
}

/**
 * Gesten einer Fläche (Bauplan, Whiteboard, Schnitt mit Griffen). Touch: ein Finger schiebt die Ansicht, Halten
 * (280 ms) hebt ein Ziel an und zieht es, zwei Finger zoomen. Maus/Stift: direkt (Ziehen ab 4 px), Mausrad zoomt,
 * Rechts-/Doppelklick → `onContext`. Beim Ziehen in den Rand schwenkt die Ansicht mit. Schwellen sind fest
 * (Grundregel 6). Die Logik steckt in `stepVeitCanvasGesture`; der Hook bindet nur Pointer-Events daran.
 */
export function useVeitCanvasGestures<T>(options: UseVeitCanvasGesturesOptions<T>): UseVeitCanvasGesturesResult<T> {
  const { ref, mode = 'surface' } = options;
  const latest = useRef(options);
  const viewRef = useRef(options.view);
  // Rückrufe und Ansicht für Ereignisse aktuell halten (die Handler lesen nur Refs).
  useLayoutEffect(() => {
    latest.current = options;
    viewRef.current = options.view;
  });

  const stateRef = useRef<VeitCanvasGestureState<T>>({ kind: 'idle' });
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);
  const lastScreen = useRef<VeitPoint | null>(null);
  const lastPointer = useRef<VeitPointerKind>('mouse');
  const startWorld = useRef<VeitPoint>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<T | null>(null);
  const [lifted, setLifted] = useState<T | null>(null);
  const [insideScroller, setInsideScroller] = useState(false);

  const context = (): VeitCanvasGestureContext => ({
    view: viewRef.current,
    mode: latest.current.mode ?? 'surface',
    minZoom: latest.current.minZoom ?? VEIT_GESTURE_MIN_ZOOM,
    maxZoom: latest.current.maxZoom ?? VEIT_GESTURE_MAX_ZOOM,
    thresholds: THRESHOLDS,
  });

  const changeView = (view: VeitCanvasView) => {
    viewRef.current = view;
    latest.current.onViewChange?.(view);
  };

  const dragInfo = (screen: VeitPoint, pointerType: VeitPointerKind) => {
    const point = veitToWorld(viewRef.current, screen);
    const start = startWorld.current;
    return { point, screen, pointerType, start, delta: { x: point.x - start.x, y: point.y - start.y } };
  };

  const clearHold = () => {
    if (holdTimer.current !== null) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  const stopEdgePan = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  // Rand-Schwenk: solange gezogen wird, schiebt jedes Bild die Ansicht, wenn der Zeiger im Rand steht.
  const edgePan = () => {
    frame.current = null;
    const state = stateRef.current;
    const element = ref.current;
    const screen = lastScreen.current;
    if (state.kind !== 'dragging' || !element || !screen || (latest.current.mode ?? 'surface') !== 'surface') return;
    const rect = element.getBoundingClientRect();
    const step = veitEdgePanStep(screen, rect, VEIT_GESTURE_EDGE_PX, VEIT_GESTURE_EDGE_SPEED_PX);
    if (step.x !== 0 || step.y !== 0) {
      const view = viewRef.current;
      changeView({ x: view.x + step.x, y: view.y + step.y, zoom: view.zoom });
      latest.current.onDrag?.(state.target, dragInfo(screen, state.pointer));
    }
    frame.current = requestAnimationFrame(edgePan);
  };

  const apply = (effect: VeitCanvasGestureEffect<T>) => {
    const o = latest.current;
    switch (effect.type) {
      case 'capture': {
        try {
          ref.current?.setPointerCapture(effect.id);
        } catch {
          // Zeiger schon weg: nichts zu fangen.
        }
        return;
      }
      case 'startHold': {
        clearHold();
        const id = effect.id;
        holdTimer.current = setTimeout(() => {
          holdTimer.current = null;
          dispatch({ type: 'hold', id });
        }, THRESHOLDS.holdMs);
        return;
      }
      case 'clearHold':
        clearHold();
        return;
      case 'lift':
        // Kurzes Vibrieren als Rückmeldung, wo verfügbar.
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(10);
        return;
      case 'tap':
        o.onTap?.(effect.target, {
          point: veitToWorld(viewRef.current, effect.point),
          screen: effect.point,
          pointerType: effect.pointer,
          additive: effect.additive || Boolean(o.multiSelect),
        });
        return;
      case 'dragStart':
        startWorld.current = veitToWorld(viewRef.current, effect.start);
        o.onDragStart?.(effect.target, dragInfo(effect.start, effect.pointer));
        if (frame.current === null && typeof requestAnimationFrame === 'function') {
          frame.current = requestAnimationFrame(edgePan);
        }
        return;
      case 'drag':
        o.onDrag?.(effect.target, dragInfo(effect.point, effect.pointer));
        return;
      case 'dragEnd':
        stopEdgePan();
        o.onDragEnd?.(effect.target, { ...dragInfo(effect.point, effect.pointer), cancelled: effect.cancelled });
        return;
      case 'view':
        changeView(effect.view);
        return;
    }
  };

  const dispatch = (event: VeitCanvasGestureEvent<T>) => {
    const step = stepVeitCanvasGesture(stateRef.current, event, context());
    stateRef.current = step.state;
    for (const effect of step.effects) apply(effect);
    const nextDragging = veitCanvasDraggingTarget(step.state);
    const nextLifted = veitCanvasLiftedTarget(step.state);
    setDragging((prev) => (prev === nextDragging ? prev : nextDragging));
    setLifted((prev) => (prev === nextLifted ? prev : nextLifted));
  };

  const screenPoint = (event: { clientX: number; clientY: number }): VeitPoint => {
    const rect = ref.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };

  const hit = (screen: VeitPoint, pointerType: VeitPointerKind): T | null =>
    latest.current.hitTest?.(veitToWorld(viewRef.current, screen), screen, pointerType) ?? null;

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    const pointer = pointerKind(event.pointerType);
    lastPointer.current = pointer;
    const point = screenPoint(event);
    lastScreen.current = point;
    dispatch({
      type: 'down',
      id: event.pointerId,
      pointer,
      point,
      button: event.button,
      additive: event.shiftKey || event.ctrlKey || event.metaKey,
      target: event.button === 0 ? hit(point, pointer) : null,
    });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (stateRef.current.kind === 'idle') return;
    const point = screenPoint(event);
    lastScreen.current = point;
    dispatch({ type: 'move', id: event.pointerId, point });
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    if (stateRef.current.kind === 'idle') return;
    dispatch({ type: 'up', id: event.pointerId, point: screenPoint(event) });
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLElement>) => {
    if (stateRef.current.kind === 'idle') return;
    dispatch({ type: 'cancel', id: event.pointerId });
  };

  const onContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    const o = latest.current;
    // Touch: langes Drücken hebt an; das Kontextmenü des Browsers käme dazwischen.
    if (lastPointer.current === 'touch') {
      if ((o.mode ?? 'surface') === 'surface') event.preventDefault();
      return;
    }
    if (!o.onContext) return;
    event.preventDefault();
    const screen = screenPoint(event);
    o.onContext(hit(screen, lastPointer.current), {
      point: veitToWorld(viewRef.current, screen),
      screen,
      pointerType: lastPointer.current,
    });
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLElement>) => {
    const o = latest.current;
    if (lastPointer.current === 'touch' || !o.onContext) return;
    const screen = screenPoint(event);
    o.onContext(hit(screen, lastPointer.current), {
      point: veitToWorld(viewRef.current, screen),
      screen,
      pointerType: lastPointer.current,
    });
  };

  // Mausrad zoomt um den Zeiger (nur `surface`; in `handles` scrollt die Seite). Nicht passiv, sonst scrollt sie mit.
  useEffect(() => {
    const element = ref.current;
    if (!element || mode !== 'surface') return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const o = latest.current;
      const rect = element.getBoundingClientRect();
      const factor = veitWheelZoomFactor(event.deltaY, event.deltaMode, VEIT_GESTURE_WHEEL_ZOOM_PER_PX);
      changeView(
        veitZoomViewAt(
          viewRef.current,
          { x: event.clientX - rect.left, y: event.clientY - rect.top },
          factor,
          o.minZoom ?? VEIT_GESTURE_MIN_ZOOM,
          o.maxZoom ?? VEIT_GESTURE_MAX_ZOOM,
        ),
      );
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
    // changeView liest nur Refs.
  }, [ref, mode]);

  // `handles`: Ein Finger auf einem Griff darf die Seite nicht scrollen. `touch-action` an den Griffen reicht dafür nicht
  // überall (Chromium wertet es an SVG-Elementen wie `<circle>` nicht aus), deshalb hier ein nicht-passives
  // `touchstart`, das nur auf einem Griff `preventDefault` ruft. Daneben bleibt der Finger beim Browser.
  useEffect(() => {
    const element = ref.current;
    if (!element || mode !== 'handles') return;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch || event.touches.length > 1) return;
      const rect = element.getBoundingClientRect();
      const screen = { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
      if (latest.current.hitTest?.(veitToWorld(viewRef.current, screen), screen, 'touch') != null) event.preventDefault();
    };
    element.addEventListener('touchstart', onTouchStart, { passive: false });
    return () => element.removeEventListener('touchstart', onTouchStart);
  }, [ref, mode]);

  // touch-action: none nur, wenn kein Vorfahre scrollt; neu prüfen, wenn Fläche oder Scroll-Container die Größe ändern.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || mode !== 'surface') return;
    const check = () => setInsideScroller(scrollingAncestor(element) !== null);
    check();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(check);
    observer.observe(element);
    for (let node = element.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (/(auto|scroll|overlay)/.test(`${style.overflowX} ${style.overflowY}`)) {
        observer.observe(node);
        if (node.firstElementChild) observer.observe(node.firstElementChild);
      }
    }
    return () => observer.disconnect();
  }, [ref, mode]);

  useEffect(
    () => () => {
      clearHold();
      stopEdgePan();
    },
    [],
  );

  // Für das Rendern (Overlays, Griffe): aus der Ansicht dieses Renders, nicht aus dem Ref.
  const { x, y, zoom } = options.view;
  const toScreen = useCallback((world: VeitPoint) => veitToScreen({ x, y, zoom }, world), [x, y, zoom]);
  const toWorld = useCallback((screen: VeitPoint) => veitToWorld({ x, y, zoom }, screen), [x, y, zoom]);

  const touchAction = veitCanvasTouchAction(mode, insideScroller);
  // Zusätzlich direkt am Element: wirkt auch, wenn der Host `@veit/react-dnd` nicht in Tailwinds `@source` hat.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.touchAction = touchAction;
    return () => {
      element.style.touchAction = '';
    };
  }, [ref, touchAction]);
  return {
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onContextMenu,
      onDoubleClick,
      className: mode === 'surface' ? `${touchAction === 'none' ? 'touch-none' : 'touch-pan-y'} select-none` : 'touch-pan-y',
    },
    dragging,
    lifted,
    toScreen,
    toWorld,
  };
}
