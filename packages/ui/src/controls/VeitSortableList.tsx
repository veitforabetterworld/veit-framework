import { GripVertical } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, View, type GestureResponderHandlers, type ViewStyle } from 'react-native';
import { SPACE, TARGET } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { useVeitScroll } from '../core/VeitScroll.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { sortApply, sortBlock, sortStep, sortTarget, type SortResult, type SortRow } from '../logic/sortable.js';

export type { SortResult as VeitSortResult } from '../logic/sortable.js';

export type VeitSortItem<T> = {
  key: string;
  item: T;
  /** Name für Screenreader. */
  label: string;
  /** Einrückung, 0 ist ganz außen. */
  depth?: number;
  /**
   * Erlaubte Einrückungen. Ohne Angabe bleibt sie, wie sie ist: Überschriften mit `depth: 0` und Einträge mit `depth: 1`
   * ergeben Gruppen, zwischen denen man verschieben kann. Für einen Baum `[0, Infinity]`.
   */
  range?: readonly [number, number];
  /** Bleibt stehen, andere ziehen daran vorbei. */
  fixed?: boolean;
};

const INDENT = SPACE[6];
const EDGE = 56;

type Drag = { from: number; count: number; height: number; index: number; depth: number };

/**
 * Liste zum Umsortieren am Griff: mit Finger oder Maus, mit Pfeiltasten und über die Aktionen des Screenreaders.
 * Eingerücktes wandert mit seiner Zeile. In einer Seite oder einem Popup scrollt sie am Rand weiter.
 */
export function VeitSortableList<T>({ items, renderItem, onSort, disabled }: { items: readonly VeitSortItem<T>[]; renderItem: (item: T) => ReactNode; onSort: (result: SortResult<T>) => void; disabled?: boolean }) {
  const scroll = useVeitScroll();
  const [drag, setDrag] = useState<Drag | null>(null);
  const offset = useRef(new Animated.Value(0)).current;
  const heights = useRef(new Map<string, number>()).current;
  const rows = useMemo<SortRow[]>(() => items.map(({ depth = 0, range = [depth, depth] }) => ({ depth, min: range[0], max: range[1] })), [items]);
  const finish = (from: number, to: { index: number; depth: number }) => {
    if (to.index === from && to.depth === rows[from]!.depth) return;
    onSort(sortApply(items.map(({ item, depth = 0 }) => ({ item, depth })), from, sortBlock(rows, from), to));
  };

  /** Ein Griff fragt immer den neuesten Stand ab; die Geste selbst lebt über das Rendern hinweg. */
  const live = useRef({ rows, items, finish, scroll });
  live.current = { rows, items, finish, scroll };
  const gestures = useRef(new Map<string, GestureResponderHandlers>()).current;
  const gestureFor = (key: string) => {
    const known = gestures.get(key);
    if (known) return known;
    let state: Drag | null = null;
    let scrolled = 0;
    let move = { dx: 0, dy: 0, y: 0 };
    let frame = { top: -Infinity, bottom: Infinity };
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      if (!state) return;
      const { rows, items } = live.current;
      const dy = move.dy + scrolled;
      offset.setValue(dy);
      const to = sortTarget(rows, items.map((item) => heights.get(item.key) ?? 0), state.from, dy, Math.round(move.dx / INDENT));
      if (to.index !== state.index || to.depth !== state.depth) setDrag((state = { ...state, ...to }));
    };
    const stop = (drop: boolean) => {
      clearInterval(timer);
      const done = state;
      state = null;
      setDrag(null);
      if (drop && done) live.current.finish(done.from, done);
    };
    const { panHandlers } = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        const { rows, items, scroll } = live.current;
        const from = items.findIndex((item) => item.key === key);
        if (from < 0) return;
        const count = sortBlock(rows, from);
        const height = items.slice(from, from + count).reduce((sum, item) => sum + (heights.get(item.key) ?? 0), 0);
        scrolled = 0;
        move = { dx: 0, dy: 0, y: NaN };
        offset.setValue(0);
        setDrag((state = { from, count, height, index: from, depth: rows[from]!.depth }));
        scroll?.measure((top, bottom) => (frame = { top, bottom }));
        timer = setInterval(() => {
          const pull = move.y < frame.top + EDGE ? move.y - frame.top - EDGE : move.y > frame.bottom - EDGE ? move.y - frame.bottom + EDGE : 0;
          if (!pull) return;
          scrolled += live.current.scroll?.by(Math.max(-EDGE, Math.min(EDGE, pull)) / 4) ?? 0;
          update();
        }, 16);
      },
      onPanResponderMove: (_, { dx, dy, moveY }) => {
        move = { dx, dy, y: moveY };
        update();
      },
      onPanResponderRelease: () => stop(true),
      onPanResponderTerminate: () => stop(false),
    });
    gestures.set(key, panHandlers);
    return panHandlers;
  };

  return (
    <View role="list">
      {items.map(({ key, item, label, depth = 0, fixed }, index) => {
        const held = drag !== null && index >= drag.from && index < drag.from + drag.count;
        // Platz machen: Zeilen zwischen alter und neuer Stelle rücken um die Höhe des Blocks.
        const rest = drag && index >= drag.from + drag.count ? index - drag.count : index;
        const shift = !drag || held ? 0 : (rest >= drag.index ? drag.height : 0) - (index >= drag.from ? drag.height : 0);
        return (
          <Row key={key} held={held} shift={shift} dragging={drag !== null} offset={offset} depth={depth + (held ? drag.depth - rows[drag.from]!.depth : 0)} onHeight={(height) => heights.set(key, height)}>
            {disabled || fixed ? null : (
              <Handle
                label={label}
                gesture={gestureFor(key)}
                onStep={(step) => {
                  const to = sortStep(rows, index, step);
                  if (to) finish(index, to);
                }}
              />
            )}
            <View style={{ flex: 1, minWidth: 0 }}>{renderItem(item)}</View>
          </Row>
        );
      })}
    </View>
  );
}

function Row({ held, shift, dragging, offset, depth, onHeight, children }: { held: boolean; shift: number; dragging: boolean; offset: Animated.Value; depth: number; onHeight: (height: number) => void; children: ReactNode }) {
  const { colors, radius } = useVeitTheme();
  const moved = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (dragging) Animated.timing(moved, { toValue: shift, duration: 140, useNativeDriver: false }).start();
  }, [dragging, moved, shift]);
  // Nach dem Loslassen steht die Zeile schon an der neuen Stelle.
  useLayoutEffect(() => {
    if (!dragging) moved.setValue(0);
  }, [dragging, moved]);
  return (
    <Animated.View
      role="listitem"
      onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)}
      style={[
        { flexDirection: 'row', alignItems: 'center', paddingLeft: depth * INDENT, transform: [{ translateY: held ? offset : moved }] },
        held ? { zIndex: 2, elevation: 6, borderRadius: radius, backgroundColor: colors.card, boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)' } : null,
      ]}
    >
      {children}
    </Animated.View>
  );
}

type Step = 'up' | 'down' | 'in' | 'out';
const KEYS: Record<string, Step> = { ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'in', ArrowLeft: 'out' };

function Handle({ label, gesture, onStep }: { label: string; gesture: GestureResponderHandlers; onStep: (step: Step) => void }) {
  const texts = useVeitTexts();
  const { colors } = useVeitTheme();
  const web =
    Platform.OS === 'web'
      ? {
          tabIndex: 0,
          onKeyDown: (event: { key: string; preventDefault: () => void }) => {
            const step = KEYS[event.key];
            if (!step) return;
            event.preventDefault();
            onStep(step);
          },
        }
      : {};
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${texts.move}: ${label}`}
      accessibilityActions={[{ name: 'up', label: texts.moveUp }, { name: 'down', label: texts.moveDown }]}
      onAccessibilityAction={({ nativeEvent }) => onStep(nativeEvent.actionName as Step)}
      {...gesture}
      {...(web as object)}
      style={[{ width: 36, minHeight: TARGET, alignItems: 'center', justifyContent: 'center' }, Platform.OS === 'web' ? ({ cursor: 'grab', touchAction: 'none', userSelect: 'none', outlineColor: colors.primary } as unknown as ViewStyle) : null]}
    >
      <VeitIcon icon={GripVertical} size={20} color={colors.mutedForeground} />
    </View>
  );
}
