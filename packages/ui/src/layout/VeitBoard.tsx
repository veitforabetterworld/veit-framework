import { ChevronsLeftRight } from 'lucide-react-native';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitPressable } from '../controls/VeitPressable.js';
import { DragItem, DragZones, DropArea, DropMark, useDragScroll, useDropIndex } from '../controls/VeitDragZones.js';
import { SPACE } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { useVeitMeasure, useVeitStage } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';

export type VeitBoardColumn<T> = {
  id: string;
  title: string;
  /** Farbstreifen über der Spalte. */
  color?: string;
  /** Schmaler Streifen, der nur Titel und Anzahl zeigt. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Knöpfe im Kopf bzw. unter den Karten. */
  actions?: ReactNode;
  footer?: ReactNode;
  cards: readonly { key: string; label: string; card: T }[];
};

/**
 * Tafel mit Spalten, in `VeitPage fill`: Karten lassen sich ziehen, mit Alt und Pfeiltasten verschieben oder über den
 * Screenreader. Auf dem Handy ist eine Spalte fast so breit wie der Schirm. `onMove`: `index` zählt ohne die Karte selbst.
 */
export function VeitBoard<T>({ label, columns, renderCard, onMove, disabled }: { label: string; columns: readonly VeitBoardColumn<T>[]; renderCard: (card: T) => ReactNode; onMove: (key: string, column: string, index: number) => void; disabled?: boolean }) {
  const cards = new Map(columns.flatMap((column) => column.cards.map(({ key, card }) => [key, card] as const)));
  return (
    <DragZones
      disabled={disabled}
      zones={columns.map(({ id, cards: own }) => ({ id, keys: own.map(({ key }) => key) }))}
      onDrop={(key, { zone, index }) => onMove(key, zone, index)}
      renderGhost={(key) => {
        const card = cards.get(key);
        return card === undefined ? null : renderCard(card);
      }}
    >
      <Columns label={label} columns={columns} renderCard={renderCard} />
    </DragZones>
  );
}

const rectOf = (view: ComponentRef<typeof ScrollView> | null) =>
  new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve) => {
    const box = view as unknown as { measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void } | null;
    if (box?.measureInWindow) box.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
    else resolve(null);
  });

function Columns<T>({ label, columns, renderCard }: { label: string; columns: readonly VeitBoardColumn<T>[]; renderCard: (card: T) => ReactNode }) {
  const insets = useSafeAreaInsets();
  const compact = useVeitStage() === 'compact';
  const [box, onLayout] = useVeitMeasure();
  const view = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  useDragScroll({ rect: () => rectOf(view.current), by: (dx) => dx && view.current?.scrollTo({ x: Math.max(0, offset.current + dx), animated: false }) });
  const width = compact && box ? Math.min(340, box.width - SPACE[8] - SPACE[3]) : 300;
  return (
    <ScrollView
      ref={view}
      horizontal
      aria-label={label}
      onLayout={onLayout}
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => (offset.current = nativeEvent.contentOffset.x)}
      style={{ flex: 1 }}
      contentContainerStyle={{ gap: SPACE[3], padding: SPACE[3], paddingBottom: SPACE[3] + insets.bottom }}
    >
      {columns.map((column) => (
        <Column key={column.id} column={column} width={width} renderCard={renderCard} />
      ))}
    </ScrollView>
  );
}

function Column<T>({ column: { id, title, color, collapsed, onToggleCollapsed, actions, footer, cards }, width, renderCard }: { column: VeitBoardColumn<T>; width: number; renderCard: (card: T) => ReactNode }) {
  const { colors, radius } = useVeitTheme();
  const texts = useVeitTexts();
  const view = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  useDragScroll({ rect: () => rectOf(view.current), by: (_, dy) => dy && view.current?.scrollTo({ y: Math.max(0, offset.current + dy), animated: false }) });
  const frame = { borderRadius: radius + 4, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.muted, overflow: 'hidden' } as const;
  const stripe = color ? <View style={{ height: 4, backgroundColor: color }} /> : null;
  if (collapsed) {
    return (
      <DropArea id={id} style={{ width: 52 }}>
        <VeitPressable label={`${texts.expand}: ${title} (${cards.length})`} expanded={false} onPress={onToggleCollapsed} style={[frame, { flex: 1, alignItems: 'stretch' }]}>
          {stripe}
          <View style={{ alignItems: 'center', gap: SPACE[2], paddingVertical: SPACE[3] }}>
            <VeitIcon icon={ChevronsLeftRight} size={16} color={colors.mutedForeground} />
            <VeitText variant="small" tone="muted">
              {cards.length}
            </VeitText>
            <View style={{ width: 24, height: 220, alignItems: 'center', justifyContent: 'center' }}>
              <VeitText variant="label" lines={1} style={{ width: 220, transform: [{ rotate: '90deg' }] }}>
                {title}
              </VeitText>
            </View>
          </View>
        </VeitPressable>
      </DropArea>
    );
  }
  return (
    <View role="region" aria-label={title} style={[frame, { width, maxHeight: '100%', alignSelf: 'stretch' }]}>
      {stripe}
      <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingLeft: SPACE[3], paddingRight: SPACE[1] }}>
        <VeitText variant="label" lines={2} style={{ flexShrink: 1 }}>
          {title}
        </VeitText>
        <VeitText variant="small" tone="muted" style={{ flexGrow: 1, paddingLeft: SPACE[1] }}>
          {cards.length}
        </VeitText>
        {actions}
      </View>
      <DropArea id={id} style={{ flexShrink: 1, flexGrow: 1, minHeight: 80 }}>
        <ScrollView ref={view} scrollEventThrottle={16} onScroll={({ nativeEvent }) => (offset.current = nativeEvent.contentOffset.y)} contentContainerStyle={{ gap: SPACE[2], paddingHorizontal: SPACE[2], paddingBottom: SPACE[2] }}>
          <Cards zone={id} cards={cards} renderCard={renderCard} />
        </ScrollView>
      </DropArea>
      {footer ? <View style={{ padding: SPACE[1], borderTopWidth: 1, borderColor: colors.border }}>{footer}</View> : null}
    </View>
  );
}

function Cards<T>({ zone, cards, renderCard }: { zone: string; cards: VeitBoardColumn<T>['cards']; renderCard: (card: T) => ReactNode }) {
  const mark = useDropIndex(zone, cards.map(({ key }) => key));
  return (
    <>
      {cards.map(({ key, label, card }, index) => (
        <View key={key} style={{ gap: SPACE[2] }}>
          {mark === index ? <DropMark /> : null}
          <DragItem id={key} label={label}>
            {renderCard(card)}
          </DragItem>
        </View>
      ))}
      {mark === cards.length ? <DropMark /> : null}
    </>
  );
}
