import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, View, type GestureResponderHandlers, type StyleProp, type ViewStyle } from 'react-native';
import { SPACE } from '../core/theme.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { dropStep, dropTarget, type DropItem, type DropRect, type DropTarget, type DropZone, type KeyStep } from '../logic/dropTarget.js';

/** Scrollbereich, der beim Ziehen am Rand weiterläuft. */
export type DragScroll = { rect: () => Promise<DropRect | null>; by: (dx: number, dy: number) => void };

type Box = ComponentRef<typeof View>;
type DragContextValue = {
  dragged: string | null;
  target: DropTarget | null;
  grid: boolean;
  disabled: boolean;
  zoneRef: (id: string) => (box: Box | null) => void;
  itemRef: (key: string) => (box: Box | null) => void;
  handlers: (key: string) => GestureResponderHandlers & object;
  step: (key: string, step: KeyStep) => void;
  addScroll: (scroll: DragScroll) => () => void;
};
const DragContext = createContext<DragContextValue | null>(null);
function useDrag(): DragContextValue {
  const value = useContext(DragContext);
  if (!value) throw new Error('DragZones fehlt');
  return value;
}

const measure = (box: Box | undefined) => new Promise<DropRect | null>((resolve) => (box ? box.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })) : resolve(null)));

/** Finger: so lange halten, bis das Ziehen beginnt; vorher scrollt die Bewegung. */
const HOLD_MS = 280;
const EDGE = 48;

/**
 * Ziehen zwischen Bereichen, Grundlage von `VeitBoard` und `VeitSortableGrid`. Maus: sofort, Finger: nach kurzem Halten,
 * Tastatur: Alt mit Pfeiltasten, Screenreader: Aktionen.
 */
export function DragZones({ zones, grid = false, disabled = false, onDrop, renderGhost, children }: { zones: readonly { id: string; keys: readonly string[] }[]; grid?: boolean; disabled?: boolean; onDrop: (key: string, target: DropTarget) => void; renderGhost: (key: string) => ReactNode; children: ReactNode }) {
  const { radius } = useVeitTheme();
  const [drag, setDrag] = useState<{ key: string; width: number; height: number } | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const root = useRef<Box>(null);
  const position = useRef(new Animated.ValueXY()).current;
  const live = useRef({ zones, onDrop, grid, disabled });
  live.current = { zones, onDrop, grid, disabled };

  const api = useMemo(() => {
    const boxes = { zone: new Map<string, Box>(), item: new Map<string, Box>() };
    const refs = new Map<string, (box: Box | null) => void>();
    const refFor = (kind: 'zone' | 'item', id: string) => {
      const name = `${kind}/${id}`;
      let ref = refs.get(name);
      if (!ref) refs.set(name, (ref = (box) => void (box ? boxes[kind].set(id, box) : boxes[kind].delete(id))));
      return ref;
    };
    const scrolls = new Set<DragScroll>();
    const gestures = new Map<string, GestureResponderHandlers & object>();
    let held: { key: string; offset: { x: number; y: number }; origin: { x: number; y: number }; point: { x: number; y: number }; rects: DropZone[]; target: DropTarget | null; timer: ReturnType<typeof setInterval> } | null = null;

    const readRects = async (): Promise<DropZone[]> =>
      (
        await Promise.all(
          live.current.zones.map(async ({ id, keys }): Promise<DropZone[]> => {
            const rect = await measure(boxes.zone.get(id));
            const items = await Promise.all(keys.map(async (key) => ({ key, rect: await measure(boxes.item.get(key)) })));
            return rect ? [{ id, ...rect, items: items.flatMap(({ key, rect: at }): DropItem[] => (at ? [{ key, ...at }] : [])) }] : [];
          }),
        )
      ).flat();

    const update = () => {
      if (!held) return;
      position.setValue({ x: held.point.x - held.offset.x - held.origin.x, y: held.point.y - held.offset.y - held.origin.y });
      const next = dropTarget(held.rects, held.point, held.key, live.current.grid);
      if (next?.zone !== held.target?.zone || next?.index !== held.target?.index) setTarget((held.target = next));
    };
    const tick = async () => {
      const now = held;
      if (!now) return;
      let moved = false;
      for (const scroll of scrolls) {
        const at = await scroll.rect();
        if (!at || held !== now) continue;
        const { x, y } = now.point;
        if (x < at.x - EDGE || x > at.x + at.width + EDGE || y < at.y - EDGE || y > at.y + at.height + EDGE) continue;
        const pull = (value: number, from: number, size: number) => (value < from + EDGE ? value - from - EDGE : value > from + size - EDGE ? value - from - size + EDGE : 0) / 3;
        const [dx, dy] = [pull(x, at.x, at.width), pull(y, at.y, at.height)];
        if (!dx && !dy) continue;
        scroll.by(dx, dy);
        moved = true;
      }
      if (!moved) return;
      const rects = await readRects();
      if (held === now) {
        now.rects = rects;
        update();
      }
    };
    const begin = async (key: string, point: { x: number; y: number }) => {
      const [item, origin, rects] = await Promise.all([measure(boxes.item.get(key)), measure(root.current ?? undefined), readRects()]);
      if (!item || !origin) return;
      held = { key, offset: { x: point.x - item.x, y: point.y - item.y }, origin, point, rects, target: null, timer: setInterval(() => void tick(), 40) };
      setDrag({ key, width: item.width, height: item.height });
      update();
    };
    const end = (drop: boolean) => {
      const done = held;
      held = null;
      if (done) clearInterval(done.timer);
      setDrag(null);
      setTarget(null);
      if (!drop || !done?.target) return;
      const from = live.current.zones.find(({ keys }) => keys.includes(done.key));
      if (from?.id !== done.target.zone || from.keys.indexOf(done.key) !== done.target.index) live.current.onDrop(done.key, done.target);
    };

    const handlers = (key: string) => {
      const known = gestures.get(key);
      if (known) return known;
      let armed = false;
      let active = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const disarm = () => {
        clearTimeout(timer);
        armed = false;
      };
      // Im Browser scrollt ein Finger sonst mit, auch wenn er schon zieht.
      const hold = (event: TouchEvent) => armed && event.cancelable && event.preventDefault();
      const touch = {
        onTouchStart: () => {
          if (live.current.disabled) return;
          timer = setTimeout(() => (armed = true), HOLD_MS);
          if (Platform.OS === 'web') document.addEventListener('touchmove', hold, { passive: false });
        },
        onTouchMove: () => void (armed || clearTimeout(timer)),
        onTouchEnd: () => {
          if (!active) disarm();
          if (Platform.OS === 'web') document.removeEventListener('touchmove', hold);
        },
        ...(Platform.OS === 'web'
          ? {
              onPointerDown: (event: { nativeEvent: PointerEvent }) => {
                if (!live.current.disabled && event.nativeEvent.pointerType === 'mouse' && event.nativeEvent.button === 0) armed = true;
              },
              onPointerUp: () => void (active || disarm()),
              // Loslassen nach dem Ziehen ist kein Klick.
              onClickCapture: (event: { stopPropagation: () => void; preventDefault: () => void }) => {
                if (!active) return;
                active = false;
                event.stopPropagation();
                event.preventDefault();
              },
              onContextMenu: (event: { preventDefault: () => void }) => void (armed && event.preventDefault()),
            }
          : {}),
      };
      const wants = (_: unknown, { dx, dy }: { dx: number; dy: number }) => armed && Math.hypot(dx, dy) > 4;
      const { panHandlers } = PanResponder.create({
        onMoveShouldSetPanResponder: wants,
        onMoveShouldSetPanResponderCapture: wants,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (_, { x0, y0, moveX, moveY }) => {
          active = true;
          void begin(key, { x: moveX || x0, y: moveY || y0 });
        },
        onPanResponderMove: (_, { moveX, moveY }) => {
          if (!held) return;
          held.point = { x: moveX, y: moveY };
          update();
        },
        onPanResponderRelease: () => {
          disarm();
          end(true);
          setTimeout(() => (active = false), 50);
        },
        onPanResponderTerminate: () => {
          disarm();
          active = false;
          end(false);
        },
      });
      const all = { ...panHandlers, ...touch };
      gestures.set(key, all);
      return all;
    };
    return {
      zoneRef: (id: string) => refFor('zone', id),
      itemRef: (key: string) => refFor('item', key),
      handlers,
      step: (key: string, step: KeyStep) => {
        const next = live.current.disabled ? null : dropStep(live.current.zones, key, step, live.current.grid);
        if (next) live.current.onDrop(key, next);
      },
      addScroll: (scroll: DragScroll) => {
        scrolls.add(scroll);
        return () => void scrolls.delete(scroll);
      },
      stop: () => end(false),
    };
  }, [position]);
  useEffect(() => api.stop, [api]);
  const value = useMemo<DragContextValue>(() => ({ ...api, dragged: drag?.key ?? null, target, grid, disabled }), [api, drag?.key, target, grid, disabled]);

  return (
    <DragContext.Provider value={value}>
      <View ref={root} collapsable={false} style={{ flex: 1, minHeight: 0 }}>
        {children}
        {drag ? (
          <Animated.View pointerEvents="none" aria-hidden style={{ position: 'absolute', top: 0, left: 0, width: drag.width, height: drag.height, zIndex: 10, borderRadius: radius, boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)', transform: [...position.getTranslateTransform(), { rotate: grid ? '0deg' : '1.5deg' }] }}>
            {renderGhost(drag.key)}
          </Animated.View>
        ) : null}
      </View>
    </DragContext.Provider>
  );
}

export const useDragScroll = (scroll: DragScroll) => {
  const { addScroll } = useDrag();
  const latest = useRef(scroll);
  latest.current = scroll;
  useEffect(() => addScroll({ rect: () => latest.current.rect(), by: (dx, dy) => latest.current.by(dx, dy) }), [addScroll]);
};

/** Ein Bereich; auch leer so groß, dass man etwas hineinlegen kann. */
export function DropArea({ id, style, children }: { id: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { zoneRef } = useDrag();
  return (
    <View ref={zoneRef(id)} collapsable={false} style={style}>
      {children}
    </View>
  );
}

const KEYS: Record<string, KeyStep> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** Vor welchem Eintrag eines Bereichs das Gezogene landet (`keys.length`: am Ende), sonst `null`. */
export function useDropIndex(zone: string, keys: readonly string[]): number | null {
  const { target, dragged } = useDrag();
  if (target?.zone !== zone) return null;
  const rest = keys.filter((key) => key !== dragged);
  return target.index < rest.length ? keys.indexOf(rest[target.index]!) : keys.length;
}

/** Strich an der Stelle, an der das Gezogene landet. */
export function DropMark() {
  const { grid } = useDrag();
  const { colors } = useVeitTheme();
  return <View style={grid ? { position: 'absolute', left: -2, top: SPACE[2], bottom: SPACE[2], width: 3, borderRadius: 2, backgroundColor: colors.primary } : { height: 3, borderRadius: 2, backgroundColor: colors.primary }} />;
}

/** Was sich ziehen lässt. */
export function DragItem({ id, label, style, children }: { id: string; label: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { itemRef, handlers, dragged, step, disabled, grid } = useDrag();
  const texts = useVeitTexts();
  const web = Platform.OS === 'web' && !disabled ? { onKeyDown: (event: { altKey: boolean; key: string; preventDefault: () => void }) => {
    const to = event.altKey ? KEYS[event.key] : undefined;
    if (!to) return;
    event.preventDefault();
    step(id, to);
  } } : {};
  return (
    <View
      ref={itemRef(id)}
      collapsable={false}
      aria-label={label}
      accessibilityActions={disabled ? undefined : [{ name: 'up', label: texts.moveUp }, { name: 'down', label: texts.moveDown }, ...(grid ? [] : [{ name: 'left', label: texts.moveLeft }, { name: 'right', label: texts.moveRight }])]}
      onAccessibilityAction={({ nativeEvent }) => step(id, nativeEvent.actionName as KeyStep)}
      {...(disabled ? null : handlers(id))}
      {...(web as object)}
      style={[{ opacity: dragged === id ? 0.35 : 1 }, Platform.OS === 'web' && !disabled ? ({ userSelect: 'none', WebkitTouchCallout: 'none' } as unknown as ViewStyle) : null, style]}
    >
      {children}
    </View>
  );
}
