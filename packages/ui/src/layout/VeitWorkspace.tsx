import { X } from 'lucide-react-native';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitIconButton } from '../controls/VeitButton.js';
import { VeitPressable } from '../controls/VeitPressable.js';
import { SPACE } from '../core/theme.js';
import { VeitScroll } from '../core/VeitScroll.js';
import { useVeitBack } from '../core/useVeitBack';
import { useVeitMeasure, useVeitStage, VeitStage, type VeitBox } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import {
  clampVeitDockHeight,
  resolveVeitDockRelease,
  VEIT_DOCK_INSET_NONE,
  VEIT_DOCK_MEDIUM_PX,
  VEIT_DOCK_SNAP_MS,
  VEIT_DOCK_WIDE_PX,
  veitDockSnapCycle,
  veitDockSnapHeights,
  type VeitDockInset,
  type VeitDockSnap,
} from '../logic/veitDock.js';

export type VeitWorkspacePanel = {
  /** Anderer Schlüssel: anderes Panel, das Blatt geht wieder halb auf. */
  id: string;
  title: string;
  onClose: () => void;
  /** Bleibt unten im Panel stehen (Speichern). */
  footer?: ReactNode;
  children: ReactNode;
};

const InsetContext = createContext<VeitDockInset>(VEIT_DOCK_INSET_NONE);
/** Vom Panel verdeckter Rand der Fläche in Pixeln: die Karte rückt ihren Ausschnitt daneben. */
export const useVeitDockInset = (): VeitDockInset => useContext(InsetContext);

export type VeitWorkspaceProps = {
  header?: ReactNode;
  /** Füllt alles aus: Karte, Zeichenfläche, 3D-Bühne. */
  surface: ReactNode;
  /** Schwebt über der Fläche, neben bzw. über dem Panel: Suche oben links, Knöpfe rechts, Werkzeuge unten. */
  topStart?: ReactNode;
  topEnd?: ReactNode;
  bottom?: ReactNode;
  /** Ein Panel zur Zeit: auf dem Handy ein Blatt von unten zum Ziehen, sonst rechts an der Seite. Zurück schließt es. */
  panel?: VeitWorkspacePanel | null;
};

/** Seite mit einer großen Fläche und einem Panel, gleich auf Handy, Tablet und Bildschirm. */
export function VeitWorkspace({ header, ...rest }: VeitWorkspaceProps) {
  const { colors } = useVeitTheme();
  return (
    <VeitStage style={{ flex: 1, backgroundColor: colors.background }}>
      {header}
      <WorkspaceBody {...rest} />
    </VeitStage>
  );
}

function WorkspaceBody({ surface, topStart, topEnd, bottom, panel }: Omit<VeitWorkspaceProps, 'header'>) {
  const { colors } = useVeitTheme();
  const stage = useVeitStage();
  const insets = useSafeAreaInsets();
  const [box, onLayout] = useVeitMeasure();
  const [snap, setSnap] = useState<VeitDockSnap>('half');
  const panelId = panel?.id ?? null;
  const [shownId, setShownId] = useState(panelId);
  if (shownId !== panelId) {
    setShownId(panelId);
    setSnap('half');
  }
  useVeitBack(panel != null, () => panel?.onClose());

  const sheet = stage === 'compact';
  const side = panel && !sheet ? (stage === 'wide' ? VEIT_DOCK_WIDE_PX : VEIT_DOCK_MEDIUM_PX) : 0;
  const heights = veitDockSnapHeights((box?.height ?? 0) - SPACE[4], 96 + insets.bottom);
  const covered = panel && sheet ? heights[snap] : 0;
  const inset = useMemo<VeitDockInset>(() => ({ ...VEIT_DOCK_INSET_NONE, right: side, bottom: covered }), [side, covered]);
  // Unter den Werkzeugen bleibt eine Zeile für Maßstab und Quellen der Karte.
  const edge = SPACE[3];
  return (
    <View onLayout={onLayout} style={{ flex: 1, overflow: 'hidden' }}>
      <InsetContext.Provider value={inset}>
        <View role="main" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
          {surface}
        </View>
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: edge, left: edge + insets.left, right: edge + side + (side ? 0 : insets.right), bottom: (bottom ? SPACE[8] : edge) + (covered || insets.bottom), gap: SPACE[2] }}
        >
          <View pointerEvents="box-none" style={{ flex: 1, minHeight: 0, flexDirection: 'row', justifyContent: 'space-between', gap: SPACE[2] }}>
            <View pointerEvents="box-none" style={{ flexShrink: 1, flexGrow: 1, maxWidth: 420, minWidth: 0 }}>
              {topStart}
            </View>
            <View pointerEvents="box-none" style={{ minHeight: 0 }}>
              {topEnd}
            </View>
          </View>
          {/* Ganz offen gehört der Platz dem Blatt. */}
          {panel && sheet && snap === 'full' ? null : bottom}
        </View>
        {panel && !sheet ? (
          <View role="complementary" aria-label={panel.title} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: side, backgroundColor: colors.card, borderLeftWidth: 1, borderColor: colors.border, paddingBottom: insets.bottom, paddingRight: insets.right }}>
            <PanelHead panel={panel} />
            <PanelBody panel={panel} />
          </View>
        ) : null}
        {panel && sheet && box ? <Sheet key={panel.id} panel={panel} box={box} snap={snap} onSnap={setSnap} heights={heights} /> : null}
      </InsetContext.Provider>
    </View>
  );
}

function PanelBody({ panel }: { panel: VeitWorkspacePanel }) {
  const { colors } = useVeitTheme();
  return (
    <>
      <VeitScroll style={{ flex: 1 }} contentContainerStyle={{ padding: SPACE[4], paddingTop: SPACE[1], gap: SPACE[4] }}>
        {panel.children}
      </VeitScroll>
      {panel.footer ? <View style={{ padding: SPACE[3], borderTopWidth: 1, borderColor: colors.border, flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[2] }}>{panel.footer}</View> : null}
    </>
  );
}

function PanelHead({ panel }: { panel: VeitWorkspacePanel }) {
  const texts = useVeitTexts();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: SPACE[4], paddingRight: SPACE[2], paddingVertical: SPACE[1] }}>
      <VeitText variant="title" lines={1} style={{ flex: 1 }}>
        {panel.title}
      </VeitText>
      <VeitIconButton icon={X} label={texts.close} onPress={panel.onClose} />
    </View>
  );
}

function Sheet({ panel, box, snap, onSnap, heights }: { panel: VeitWorkspacePanel; box: VeitBox; snap: VeitDockSnap; onSnap: (snap: VeitDockSnap) => void; heights: ReturnType<typeof veitDockSnapHeights> }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  const insets = useSafeAreaInsets();
  const target = heights[snap];
  const height = useRef(new Animated.Value(0)).current;
  const live = useRef({ snap, heights, onSnap, onClose: panel.onClose });
  live.current = { snap, heights, onSnap, onClose: panel.onClose };
  const settle = useRef((to: number) => Animated.timing(height, { toValue: to, duration: VEIT_DOCK_SNAP_MS, useNativeDriver: false }).start()).current;
  useEffect(() => settle(target), [settle, target]);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, move) => Math.abs(move.dy) > 6 && Math.abs(move.dy) > Math.abs(move.dx),
        onPanResponderMove: (_, move) => {
          const now = live.current;
          const wanted = now.heights[now.snap] - move.dy;
          height.setValue(wanted < now.heights.peek ? Math.max(0, wanted) : clampVeitDockHeight(now.heights, wanted));
        },
        onPanResponderRelease: (_, move) => {
          const now = live.current;
          const at = now.heights[now.snap] - move.dy;
          // Deutlich unter den kleinsten Rastpunkt gezogen: weg damit.
          if (at < now.heights.peek * 0.6) {
            now.onClose();
            return;
          }
          const next = resolveVeitDockRelease(now.heights, at, -move.vy, now.snap);
          settle(now.heights[next]);
          now.onSnap(next);
        },
        onPanResponderTerminate: () => settle(live.current.heights[live.current.snap]),
      }),
    [height, settle],
  );
  return (
    <Animated.View
      role="complementary"
      aria-label={panel.title}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, maxHeight: box.height, backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.border, overflow: 'hidden', boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.18)', paddingBottom: insets.bottom }}
    >
      <View {...pan.panHandlers}>
        <VeitPressable label={snap === 'full' ? texts.collapse : texts.expand} expanded={snap !== 'peek'} onPress={() => onSnap(veitDockSnapCycle(snap))} style={{ alignItems: 'center', paddingTop: SPACE[2], paddingBottom: SPACE[1] }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.mutedForeground, opacity: 0.5 }} />
        </VeitPressable>
      </View>
      <View {...pan.panHandlers}>
        <PanelHead panel={panel} />
      </View>
      <PanelBody panel={panel} />
    </Animated.View>
  );
}
