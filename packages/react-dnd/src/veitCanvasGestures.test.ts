import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  VEIT_DND_TOUCH_DELAY_MS,
  VEIT_DND_TOUCH_TOLERANCE_PX,
  VEIT_GESTURE_EDGE_PX,
  VEIT_GESTURE_EDGE_SPEED_PX,
  VEIT_GESTURE_POINTER_DRAG_PX,
} from './constants.ts';
import {
  stepVeitCanvasGesture,
  veitCanvasDraggingTarget,
  veitCanvasLiftedTarget,
  veitCanvasTouchAction,
  veitEdgePanStep,
  veitIsScrolling,
  veitPanView,
  veitPinchView,
  veitToScreen,
  veitToWorld,
  veitWheelZoomFactor,
  veitZoomViewAt,
  type VeitCanvasGestureContext,
  type VeitCanvasGestureEffect,
  type VeitCanvasGestureEvent,
  type VeitCanvasGestureState,
  type VeitPointerKind,
} from './veitCanvasGestures.ts';

type Node = { id: string };
const NODE: Node = { id: 'n1' };

const ctx = (over: Partial<VeitCanvasGestureContext> = {}): VeitCanvasGestureContext => ({
  view: { x: 0, y: 0, zoom: 1 },
  mode: 'surface',
  minZoom: 0.2,
  maxZoom: 4,
  thresholds: {
    holdMs: VEIT_DND_TOUCH_DELAY_MS,
    touchTolerancePx: VEIT_DND_TOUCH_TOLERANCE_PX,
    pointerDragPx: VEIT_GESTURE_POINTER_DRAG_PX,
  },
  ...over,
});

/** Spielt eine Ereignisfolge ab und sammelt alle Effekte. */
function run(
  events: VeitCanvasGestureEvent<Node>[],
  c: VeitCanvasGestureContext = ctx(),
): { state: VeitCanvasGestureState<Node>; effects: VeitCanvasGestureEffect<Node>[] } {
  let state: VeitCanvasGestureState<Node> = { kind: 'idle' };
  const effects: VeitCanvasGestureEffect<Node>[] = [];
  for (const event of events) {
    const step = stepVeitCanvasGesture(state, event, c);
    state = step.state;
    effects.push(...step.effects);
  }
  return { state, effects };
}

const down = (
  pointer: VeitPointerKind,
  x: number,
  y: number,
  target: Node | null = null,
  id = 1,
  extra: { button?: number; additive?: boolean } = {},
): VeitCanvasGestureEvent<Node> => ({
  type: 'down',
  id,
  pointer,
  point: { x, y },
  button: extra.button ?? 0,
  additive: extra.additive ?? false,
  target,
});
const move = (x: number, y: number, id = 1): VeitCanvasGestureEvent<Node> => ({ type: 'move', id, point: { x, y } });
const up = (x: number, y: number, id = 1): VeitCanvasGestureEvent<Node> => ({ type: 'up', id, point: { x, y } });
const types = (effects: VeitCanvasGestureEffect<Node>[]) => effects.map((e) => e.type);

test('feste Werte: Halten 280 ms und 8 px Toleranz wie bei Sortierlisten, Maus ab 4 px', () => {
  assert.equal(VEIT_DND_TOUCH_DELAY_MS, 280);
  assert.equal(VEIT_DND_TOUCH_TOLERANCE_PX, 8);
  assert.equal(VEIT_GESTURE_POINTER_DRAG_PX, 4);
  assert.equal(VEIT_GESTURE_EDGE_PX, 32);
});

test('Touch: Tippen auf ein Ziel wählt es (Timer läuft und wird beim Loslassen gelöscht)', () => {
  const { state, effects } = run([down('touch', 10, 10, NODE), move(13, 12), up(13, 12)]);
  assert.equal(state.kind, 'idle');
  assert.deepEqual(types(effects), ['capture', 'startHold', 'clearHold', 'tap']);
  const tap = effects.at(-1);
  assert.ok(tap?.type === 'tap');
  assert.equal(tap.target, NODE);
  assert.deepEqual(tap.point, { x: 10, y: 10 });
});

test('Touch: Tippen auf leere Fläche meldet ein Ziel null (Auswahl aufheben)', () => {
  const { effects } = run([down('touch', 10, 10), up(10, 10)]);
  const tap = effects.find((e) => e.type === 'tap');
  assert.ok(tap?.type === 'tap');
  assert.equal(tap.target, null);
  assert.ok(!effects.some((e) => e.type === 'startHold'), 'ohne Ziel kein Halte-Timer');
});

test('Touch: ein Finger schiebt die Ansicht, auch über einem Ziel (nichts wird gezogen)', () => {
  const { state, effects } = run([down('touch', 100, 100, NODE), move(130, 90)]);
  assert.equal(state.kind, 'panning');
  assert.ok(types(effects).includes('clearHold'));
  const view = effects.find((e) => e.type === 'view');
  assert.ok(view?.type === 'view');
  // Inhalt folgt dem Finger ab der Berührung, ohne Sprung um die Toleranz.
  assert.deepEqual(view.view, { x: 30, y: -10, zoom: 1 });
  assert.ok(!effects.some((e) => e.type === 'dragStart'));
});

test('Touch: Halten hebt an, danach zieht der Finger das Ziel', () => {
  const lifted = run([down('touch', 50, 50, NODE), move(53, 51), { type: 'hold', id: 1 }]);
  assert.equal(lifted.state.kind, 'lifted');
  assert.equal(veitCanvasLiftedTarget(lifted.state), NODE);
  assert.ok(types(lifted.effects).includes('lift'));

  const dragged = run([down('touch', 50, 50, NODE), { type: 'hold', id: 1 }, move(80, 50), move(90, 60), up(90, 60)]);
  assert.deepEqual(types(dragged.effects), ['capture', 'startHold', 'lift', 'dragStart', 'drag', 'drag', 'dragEnd']);
  const end = dragged.effects.at(-1);
  assert.ok(end?.type === 'dragEnd');
  assert.deepEqual(end.start, { x: 50, y: 50 });
  assert.deepEqual(end.point, { x: 90, y: 60 });
  assert.equal(end.cancelled, false);
});

test('Touch: während des Ziehens bleibt das Ziel angehoben', () => {
  const { state } = run([down('touch', 0, 0, NODE), { type: 'hold', id: 1 }, move(40, 0)]);
  assert.equal(veitCanvasDraggingTarget(state), NODE);
  assert.equal(veitCanvasLiftedTarget(state), NODE);
});

test('Touch: Halten ohne Bewegung und Loslassen wählt wie Antippen', () => {
  const { effects } = run([down('touch', 0, 0, NODE), { type: 'hold', id: 1 }, up(2, 2)]);
  assert.deepEqual(types(effects), ['capture', 'startHold', 'lift', 'tap']);
});

test('Touch: der Timer kommt nach dem Schieben zu spät und hebt nichts an', () => {
  const { state, effects } = run([down('touch', 0, 0, NODE), move(20, 0), { type: 'hold', id: 1 }]);
  assert.equal(state.kind, 'panning');
  assert.ok(!effects.some((e) => e.type === 'lift'));
});

test('Touch: Halten auf leerer Fläche hebt nichts an', () => {
  const { state } = run([down('touch', 0, 0), { type: 'hold', id: 1 }]);
  assert.equal(state.kind, 'pending');
});

test('Touch: zwei Finger zoomen um ihre Mitte', () => {
  const { state, effects } = run([
    down('touch', 100, 100, null, 1),
    down('touch', 200, 100, null, 2),
    move(250, 100, 2),
  ]);
  assert.equal(state.kind, 'pinching');
  const view = effects.filter((e) => e.type === 'view').at(-1);
  assert.ok(view?.type === 'view');
  // Abstand 100 → 150: Zoom 1,5; Weltpunkt der Startmitte (150) liegt unter der neuen Mitte (175).
  assert.equal(view.view.zoom, 1.5);
  assert.equal(view.view.x, 175 - 150 * 1.5);
});

test('Touch: zweiter Finger während des Haltens bricht das Anheben ab und zoomt', () => {
  const { state, effects } = run([down('touch', 0, 0, NODE, 1), down('touch', 50, 0, null, 2), { type: 'hold', id: 1 }]);
  assert.equal(state.kind, 'pinching');
  assert.ok(types(effects).includes('clearHold'));
  assert.ok(!effects.some((e) => e.type === 'lift'));
});

test('Touch: nach dem Zoomen schiebt der verbleibende Finger weiter', () => {
  const { state } = run([down('touch', 0, 0, null, 1), down('touch', 100, 0, null, 2), up(100, 0, 2)]);
  assert.equal(state.kind, 'panning');
});

test('Maus: Ziehen eines Ziels ab 4 px, ohne Halten', () => {
  const short = run([down('mouse', 0, 0, NODE), move(3, 0), up(3, 0)]);
  assert.deepEqual(types(short.effects), ['capture', 'tap']);
  const long = run([down('mouse', 0, 0, NODE), move(5, 0)]);
  assert.deepEqual(types(long.effects), ['capture', 'dragStart', 'drag']);
});

test('Maus: leere Fläche ziehen schiebt die Ansicht', () => {
  const { state } = run([down('mouse', 0, 0), move(10, 0)]);
  assert.equal(state.kind, 'panning');
});

test('Maus: rechte Taste startet keine Geste (Kontextmenü läuft über contextmenu)', () => {
  const { state, effects } = run([down('mouse', 0, 0, NODE, 1, { button: 2 })]);
  assert.equal(state.kind, 'idle');
  assert.deepEqual(effects, []);
});

test('Umschalt/Mehrfachauswahl wird beim Tippen weitergegeben', () => {
  const { effects } = run([down('mouse', 0, 0, NODE, 1, { additive: true }), up(0, 0)]);
  const tap = effects.find((e) => e.type === 'tap');
  assert.ok(tap?.type === 'tap');
  assert.equal(tap.additive, true);
});

test('Stift wirkt direkt wie die Maus', () => {
  const { effects } = run([down('pen', 0, 0, NODE), move(6, 0)]);
  assert.deepEqual(types(effects), ['capture', 'dragStart', 'drag']);
});

test('Abbruch durch den Browser: kein Tippen, Ziehen endet mit cancelled', () => {
  const tap = run([down('touch', 0, 0, NODE), { type: 'cancel', id: 1 }]);
  assert.ok(!tap.effects.some((e) => e.type === 'tap'));
  const drag = run([down('mouse', 0, 0, NODE), move(20, 0), { type: 'cancel', id: 1 }]);
  const end = drag.effects.at(-1);
  assert.ok(end?.type === 'dragEnd');
  assert.equal(end.cancelled, true);
});

test('handles: Touch auf leerer Fläche gehört dem Browser (kein Fangen, kein Schieben)', () => {
  const c = ctx({ mode: 'handles' });
  const scroll = run([down('touch', 0, 0), move(0, 40)], c);
  assert.equal(scroll.state.kind, 'ignored');
  assert.ok(!scroll.effects.some((e) => e.type === 'capture' || e.type === 'view'));
  const tap = run([down('touch', 0, 0), up(0, 0)], c);
  assert.ok(tap.effects.some((e) => e.type === 'tap'));
});

test('handles: Touch auf einem Griff zieht direkt (Griffe sind touch-none), ohne Halten', () => {
  const c = ctx({ mode: 'handles' });
  const { effects } = run([down('touch', 0, 0, NODE), move(5, 0), move(12, 0)], c);
  assert.deepEqual(types(effects), ['capture', 'dragStart', 'drag']);
});

test('handles: kein Zoomen mit zwei Fingern', () => {
  const { state } = run([down('touch', 0, 0, null, 1), down('touch', 50, 0, null, 2)], ctx({ mode: 'handles' }));
  assert.equal(state.kind, 'pending');
});

test('Ansicht: toScreen und toWorld sind invers', () => {
  const view = { x: 40, y: -20, zoom: 2 };
  const world = { x: 7, y: 9 };
  assert.deepEqual(veitToWorld(view, veitToScreen(view, world)), world);
});

test('Ansicht: Schieben und Zoomen um einen Punkt', () => {
  assert.deepEqual(veitPanView({ x: 1, y: 2, zoom: 3 }, { x: 0, y: 0 }, { x: 5, y: -5 }), { x: 6, y: -3, zoom: 3 });
  const zoomed = veitZoomViewAt({ x: 0, y: 0, zoom: 1 }, { x: 100, y: 100 }, 2, 0.2, 4);
  assert.deepEqual(zoomed, { x: -100, y: -100, zoom: 2 });
  assert.equal(veitZoomViewAt({ x: 0, y: 0, zoom: 3 }, { x: 0, y: 0 }, 10, 0.2, 4).zoom, 4);
});

test('Zoom mit zwei Fingern bleibt in den Grenzen', () => {
  const view = veitPinchView({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 1000, y: 0 }, 0.2, 4);
  assert.equal(view.zoom, 4);
});

test('Mausrad: nach oben vergrößern, nach unten verkleinern', () => {
  assert.ok(veitWheelZoomFactor(-100, 0, 0.0015) > 1);
  assert.ok(veitWheelZoomFactor(100, 0, 0.0015) < 1);
  assert.equal(veitWheelZoomFactor(3, 1, 0.0015), veitWheelZoomFactor(48, 0, 0.0015));
});

test('Rand-Schwenk: nur im Rand, schneller je tiefer, ganz am Rand volles Tempo', () => {
  const size = { width: 400, height: 300 };
  const step = (x: number, y: number) => veitEdgePanStep({ x, y }, size, VEIT_GESTURE_EDGE_PX, VEIT_GESTURE_EDGE_SPEED_PX);
  assert.deepEqual(step(200, 150), { x: 0, y: 0 });
  assert.equal(step(0, 150).x, VEIT_GESTURE_EDGE_SPEED_PX);
  assert.equal(step(-50, 150).x, VEIT_GESTURE_EDGE_SPEED_PX, 'außerhalb gedeckelt');
  assert.equal(step(16, 150).x, VEIT_GESTURE_EDGE_SPEED_PX / 2);
  assert.equal(step(400, 150).x, -VEIT_GESTURE_EDGE_SPEED_PX);
  assert.equal(step(200, 300).y, -VEIT_GESTURE_EDGE_SPEED_PX);
  assert.deepEqual(veitEdgePanStep({ x: 0, y: 0 }, { width: 50, height: 50 }, 32, 14), { x: 0, y: 0 }, 'zu klein: kein Schwenk');
});

test('touch-action: none nur auf einer Fläche außerhalb eines scrollenden Containers', () => {
  assert.equal(veitCanvasTouchAction('surface', false), 'none');
  assert.equal(veitCanvasTouchAction('surface', true), 'pan-y');
  assert.equal(veitCanvasTouchAction('handles', false), 'pan-y');
});

test('Scroll-Container: nur wenn Überlauf erlaubt und Inhalt größer ist', () => {
  const box = { overflowX: 'visible', overflowY: 'auto', scrollWidth: 100, clientWidth: 100, scrollHeight: 500, clientHeight: 500 };
  assert.equal(veitIsScrolling(box), false, 'main mit overflow-auto, der gerade nicht scrollt');
  assert.equal(veitIsScrolling({ ...box, scrollHeight: 900 }), true);
  assert.equal(veitIsScrolling({ ...box, overflowY: 'hidden', scrollHeight: 900 }), false);
});
