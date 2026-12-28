import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Vibration, View } from 'react-native';
import { useCanvasInput, type CanvasInput } from '../core/canvasInput.js';
import {
  HOLD_MS,
  stepVeitCanvasGesture,
  veitCanvasDraggingTarget,
  veitCanvasLiftedTarget,
  veitEdgePanStep,
  veitToWorld,
  veitWheelZoomFactor,
  veitZoomViewAt,
  type VeitCanvasGestureEffect,
  type VeitCanvasGestureEvent,
  type VeitCanvasGestureState,
  type VeitCanvasView,
  type VeitPoint,
  type VeitPointerKind,
} from '../logic/canvasGestures.js';

/** `point` in Koordinaten der Zeichnung, `screen` relativ zur Fläche. */
export type VeitCanvasPoint = { point: VeitPoint; screen: VeitPoint; pointer: VeitPointerKind };
/** `delta` ist die Strecke seit `start`, in Koordinaten der Zeichnung. */
export type VeitCanvasDrag = VeitCanvasPoint & { start: VeitPoint; delta: VeitPoint };

type Props<T> = {
  /** Name für Screenreader. */
  label: string;
  /** Bildschirm = Zeichnung × `zoom` + (`x`, `y`). */
  view: VeitCanvasView;
  onViewChange: (view: VeitCanvasView) => void;
  minZoom?: number;
  maxZoom?: number;
  /** Was an einem Punkt liegt, sonst `null`. */
  hitTest: (at: VeitCanvasPoint) => T | null;
  /** `null`: leere Fläche, Auswahl aufheben. `additive`: Umschalt oder Strg gedrückt. */
  onTap?: (target: T | null, at: VeitCanvasPoint & { additive: boolean }) => void;
  onDragStart?: (target: T, at: VeitCanvasDrag) => void;
  onDrag?: (target: T, at: VeitCanvasDrag) => void;
  /** `cancelled`: vom System abgebrochen, alles zurücksetzen. */
  onDragEnd?: (target: T, at: VeitCanvasDrag & { cancelled: boolean }) => void;
  /** Rechtsklick oder Doppelklick, z. B. „Teil hinzufügen“ an der Stelle. Dafür braucht es auch einen Knopf. */
  onContext?: (target: T | null, at: VeitCanvasPoint) => void;
  /** Ziel unter der Maus. */
  onHover?: (target: T | null) => void;
  /** Taste auf der Fläche; `true`, wenn sie verarbeitet wurde. */
  onKey?: (key: string) => boolean;
  /** Die Zeichnung, fängt selbst keine Finger. `active`: gezogen oder nach dem Halten angehoben. */
  children: (active: T | null) => ReactNode;
};

/**
 * Zeichenfläche: ein Finger schiebt, zwei zoomen, Halten hebt ein Ziel an und zieht es. Die Maus zieht Ziele direkt, das
 * Rad zoomt. Beim Ziehen an den Rand läuft die Ansicht mit. Füllt den Platz und gehört nicht in eine scrollende Seite.
 */
export function VeitCanvas<T>(props: Props<T>) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const size = useRef({ width: 0, height: 0 });
  const latest = useRef(props);
  latest.current = props;
  /** Innerhalb eines Ereignisses schon weiter als das letzte Rendern. */
  const view = useRef(props.view);
  view.current = props.view;
  const [active, setActive] = useState<T | null>(null);
  const engine = useRef<{ input: CanvasInput; stop: () => void } | null>(null);
  engine.current ??= createEngine<T>(latest, view, size, setActive);
  const input = useRef(engine.current.input);
  const responder = useCanvasInput(ref, input);
  useEffect(() => () => engine.current?.stop(), []);
  return (
    <View
      ref={ref}
      {...responder}
      tabIndex={0}
      accessibilityLabel={props.label}
      onLayout={({ nativeEvent }) => (size.current = nativeEvent.layout)}
      style={{ flex: 1, overflow: 'hidden' }}
    >
      <View pointerEvents="none" style={{ flex: 1 }}>
        {props.children(active)}
      </View>
    </View>
  );
}

type Current<V> = { current: V };

function createEngine<T>(latest: Current<Props<T>>, view: Current<VeitCanvasView>, size: Current<{ width: number; height: number }>, setActive: (target: T | null) => void) {
  let state: VeitCanvasGestureState<T> = { kind: 'idle' };
  let hold: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let screen: VeitPoint = { x: 0, y: 0 };
  let start: VeitPoint = { x: 0, y: 0 };

  const limits = () => ({ minZoom: latest.current.minZoom ?? 0.2, maxZoom: latest.current.maxZoom ?? 4 });
  const at = (screen: VeitPoint, pointer: VeitPointerKind): VeitCanvasPoint => ({ point: veitToWorld(view.current, screen), screen, pointer });
  const drag = (screen: VeitPoint, pointer: VeitPointerKind): VeitCanvasDrag => {
    const here = at(screen, pointer);
    return { ...here, start, delta: { x: here.point.x - start.x, y: here.point.y - start.y } };
  };
  const show = (next: VeitCanvasView) => {
    view.current = next;
    latest.current.onViewChange(next);
  };
  const edge = () => {
    if (state.kind !== 'dragging') return;
    const step = veitEdgePanStep(screen, size.current);
    if (step.x !== 0 || step.y !== 0) {
      show({ ...view.current, x: view.current.x + step.x, y: view.current.y + step.y });
      latest.current.onDrag?.(state.target, drag(screen, state.pointer));
    }
    frame = requestAnimationFrame(edge);
  };
  const apply = (effect: VeitCanvasGestureEffect<T>) => {
    const props = latest.current;
    switch (effect.type) {
      case 'startHold':
        hold = setTimeout(() => dispatch({ type: 'hold', id: effect.id }), HOLD_MS);
        return;
      case 'clearHold':
        clearTimeout(hold);
        return;
      case 'lift':
        Vibration.vibrate(10);
        return;
      case 'tap':
        props.onTap?.(effect.target, { ...at(effect.point, effect.pointer), additive: effect.additive });
        return;
      case 'dragStart':
        start = veitToWorld(view.current, effect.start);
        props.onDragStart?.(effect.target, drag(effect.start, effect.pointer));
        frame = requestAnimationFrame(edge);
        return;
      case 'drag':
        props.onDrag?.(effect.target, drag(effect.point, effect.pointer));
        return;
      case 'dragEnd':
        cancelAnimationFrame(frame);
        props.onDragEnd?.(effect.target, { ...drag(effect.point, effect.pointer), cancelled: effect.cancelled });
        return;
      case 'view':
        show(effect.view);
    }
  };
  const dispatch = (event: VeitCanvasGestureEvent<T>) => {
    const step = stepVeitCanvasGesture(state, event, { view: view.current, ...limits() });
    state = step.state;
    step.effects.forEach(apply);
    setActive(veitCanvasDraggingTarget(state) ?? veitCanvasLiftedTarget(state));
  };

  const input: CanvasInput = {
    down: (id, pointer, point, button, additive) => {
      screen = point;
      dispatch({ type: 'down', id, pointer, point, button, additive, target: button === 0 ? latest.current.hitTest(at(point, pointer)) : null });
    },
    move: (id, point) => {
      if (state.kind === 'idle') return;
      screen = point;
      dispatch({ type: 'move', id, point });
    },
    up: (id, point) => dispatch({ type: 'up', id, point }),
    cancel: (id) => dispatch({ type: 'cancel', id }),
    hover: (point) => latest.current.onHover?.(point && latest.current.hitTest(at(point, 'mouse'))),
    context: (point, pointer) => latest.current.onContext?.(latest.current.hitTest(at(point, pointer)), at(point, pointer)),
    wheel: (point, deltaY, deltaMode) => {
      const { minZoom, maxZoom } = limits();
      show(veitZoomViewAt(view.current, point, veitWheelZoomFactor(deltaY, deltaMode), minZoom, maxZoom));
    },
    key: (key) => latest.current.onKey?.(key) === true,
  };
  return {
    input,
    stop: () => {
      clearTimeout(hold);
      cancelAnimationFrame(frame);
    },
  };
}
