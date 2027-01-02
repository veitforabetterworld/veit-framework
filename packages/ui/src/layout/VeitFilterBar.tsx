import { ArrowUpDown, ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { PanResponder, ScrollView, View } from 'react-native';
import { VeitButton, VeitIconButton } from '../controls/VeitButton.js';
import { VeitSearchField } from '../controls/VeitField.js';
import { VeitPressable } from '../controls/VeitPressable.js';
import { SPACE, withAlpha } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { useVeitStage } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitPopup } from '../popup/VeitPopup.js';
import { useVeitMenuAnchor, VeitMenu } from '../popup/VeitMenu.js';

export type VeitActiveFilter = { id: string; label: string; onRemove: () => void };
export type VeitSort<T extends string> = { value: T; items: readonly { value: T; label: string }[]; onChange: (value: T) => void };

export type VeitFilterBarProps<T extends string> = {
  search?: { value: string; onChange: (value: string) => void; label?: string };
  /** Immer sichtbar: der eine Filter, den man ständig braucht (`VeitFilterChips`). Auf dem Handy seitlich schiebbar. */
  chips?: ReactNode;
  /** Alle weiteren Filter, im Popup hinter „Filter“. */
  filters?: ReactNode;
  /** Was davon gerade gilt, zum Wegnehmen. */
  active?: readonly VeitActiveFilter[];
  onReset?: () => void;
  sort?: VeitSort<T>;
  /** Wie viele Treffer es sind, fertiger Text. */
  count?: string;
};

/** Suche, Filter und Sortierung über einer Liste, am besten als `subheader` der Seite. */
export function VeitFilterBar<T extends string = string>({ search, chips, filters, active = [], onReset, sort, count }: VeitFilterBarProps<T>) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  const wide = useVeitStage() !== 'compact';
  const [open, setOpen] = useState(false);
  const menu = useVeitMenuAnchor();
  const sortName = sort?.items.find((item) => item.value === sort.value)?.label;
  const strip = chips ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: wide ? 1 : 0, flexShrink: 1 }} contentContainerStyle={{ gap: SPACE[2], alignItems: 'center' }}>
      {chips}
    </ScrollView>
  ) : null;
  return (
    <View accessibilityRole="search" style={{ gap: SPACE[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2] }}>
        {search ? (
          <View style={{ flex: 1, maxWidth: 420 }}>
            <VeitSearchField value={search.value} onChangeText={search.onChange} label={search.label} />
          </View>
        ) : null}
        {wide || !search ? strip : null}
        {wide || !search ? <View style={{ flex: strip ? 0 : 1 }} /> : null}
        {filters ? <VeitIconButton icon={SlidersHorizontal} label={texts.filter} variant="secondary" badge={active.length || undefined} expanded={open} onPress={() => setOpen(true)} /> : null}
        {sort ? <VeitIconButton ref={menu.ref} icon={ArrowUpDown} label={`${texts.sort}: ${sortName ?? ''}`} variant="secondary" expanded={menu.open} onPress={menu.show} /> : null}
      </View>
      {wide || !search ? null : strip}
      {active.length > 0 || count ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE[2] }}>
          {active.map(({ id, label, onRemove }) => (
            <VeitPressable key={id} label={`${texts.removeFilter}: ${label}`} onPress={onRemove} style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingHorizontal: SPACE[3], borderRadius: 999, backgroundColor: withAlpha(colors.primary, 0.12) }}>
              <VeitText variant="small" tone="primary">
                {label}
              </VeitText>
              <VeitIcon icon={X} size={14} color={colors.primary} />
            </VeitPressable>
          ))}
          {active.length > 1 && onReset ? <VeitButton variant="ghost" title={texts.resetFilters} onPress={onReset} style={{ minHeight: 32, paddingVertical: 0 }} /> : null}
          {count ? (
            <VeitText variant="small" tone="muted" style={{ marginLeft: active.length > 0 ? 'auto' : 0 }}>
              {count}
            </VeitText>
          ) : null}
        </View>
      ) : null}
      {filters ? (
        <VeitPopup open={open} onClose={() => setOpen(false)} title={texts.filter} actions={<FilterDone onReset={active.length > 0 ? onReset : undefined} onDone={() => setOpen(false)} />}>
          {filters}
        </VeitPopup>
      ) : null}
      {sort ? <VeitMenu open={menu.open} anchor={menu.anchor} onClose={menu.hide} title={texts.sort} items={sort.items.map(({ value, label }) => ({ key: value, label, selected: value === sort.value, onPress: () => sort.onChange(value) }))} /> : null}
    </View>
  );
}

function FilterDone({ onReset, onDone }: { onReset?: () => void; onDone: () => void }) {
  const texts = useVeitTexts();
  return (
    <>
      {onReset ? <VeitButton variant="ghost" title={texts.resetFilters} onPress={onReset} /> : null}
      <VeitButton title={texts.done} onPress={onDone} />
    </>
  );
}

/** Schnellfilter: eine Reihe kleiner Knöpfe, einer oder keiner gilt. `count` zeigt, was dahinter liegt. */
export function VeitFilterChips<T extends string | number>({ label, value, options, onChange }: { label: string; value: T | null; options: readonly { value: T; label: string; count?: number; color?: string }[]; onChange: (value: T) => void }) {
  const { colors } = useVeitTheme();
  return (
    <View role="radiogroup" aria-label={label} style={{ flexDirection: 'row', gap: SPACE[2] }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <VeitPressable
            key={option.value}
            role="radio"
            checked={on}
            hitSlop={4}
            onPress={() => onChange(option.value)}
            style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingHorizontal: SPACE[3], borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? withAlpha(colors.primary, 0.12) : colors.card }}
          >
            {option.color ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: option.color }} /> : null}
            <VeitText variant="small" tone={on ? 'primary' : 'default'} style={{ fontWeight: '600' }}>
              {option.label}
            </VeitText>
            {option.count ? (
              <VeitText variant="small" tone={on ? 'primary' : 'muted'} style={{ fontVariant: ['tabular-nums'] }}>
                {option.count}
              </VeitText>
            ) : null}
          </VeitPressable>
        );
      })}
    </View>
  );
}

export type VeitPeriod = {
  /** Was gerade zu sehen ist, z. B. „Januar 2027“. */
  label: string;
  onPrevious?: () => void;
  onNext?: () => void;
  /** Springt zum heutigen Tag bzw. Jahr. */
  onToday?: () => void;
  /** Tippen auf die Bezeichnung, z. B. um einen Tag zu wählen. */
  onPick?: () => void;
};

/** Blättern durch Monate, Wochen oder Jahre. `children` steht rechts, z. B. die Ansicht. */
export function VeitPeriodBar({ period: { label, onPrevious, onNext, onToday, onPick }, children }: { period: VeitPeriod; children?: ReactNode }) {
  const texts = useVeitTexts();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE[1] }}>
      <VeitIconButton icon={ChevronLeft} label={texts.previous} disabled={!onPrevious} onPress={onPrevious} />
      <VeitIconButton icon={ChevronRight} label={texts.next} disabled={!onNext} onPress={onNext} />
      {onPick ? <VeitButton variant="ghost" title={label} onPress={onPick} /> : <VeitText variant="label" style={{ paddingHorizontal: SPACE[2] }}>{label}</VeitText>}
      {onToday ? <VeitButton variant="secondary" title={texts.today} onPress={onToday} /> : null}
      <View style={{ flex: 1 }} />
      {children}
    </View>
  );
}

/** Wischen nach links und rechts blättert. */
export function VeitSwipePager({ onPrevious, onNext, children }: Pick<VeitPeriod, 'onPrevious' | 'onNext'> & { children: ReactNode }) {
  const live = useRef({ onPrevious, onNext });
  live.current = { onPrevious, onNext };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy, numberActiveTouches }) => numberActiveTouches === 1 && Math.abs(dx) > 24 && Math.abs(dx) > 2 * Math.abs(dy),
      onPanResponderRelease: (_, { dx }) => {
        if (dx > 60) live.current.onPrevious?.();
        else if (dx < -60) live.current.onNext?.();
      },
    }),
  ).current;
  return (
    <View {...pan.panHandlers} style={{ flex: 1, minHeight: 0 }}>
      {children}
    </View>
  );
}

/** Ersetzt die Filterleiste, solange mehrere Zeilen ausgewählt werden. */
export function VeitSelectionBar({ label, onClose, onSelectAll, actions }: { label: string; onClose: () => void; /** Fehlt, wenn schon alles gewählt ist. */ onSelectAll?: () => void; actions: ReactNode }) {
  const { colors, radius } = useVeitTheme();
  const texts = useVeitTexts();
  return (
    <View accessibilityRole="toolbar" aria-label={label} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE[2], paddingRight: SPACE[2], borderRadius: radius, backgroundColor: withAlpha(colors.primary, 0.1) }}>
      <VeitIconButton icon={X} label={texts.endSelection} onPress={onClose} />
      <VeitText variant="label" style={{ flexGrow: 1 }}>
        {label}
      </VeitText>
      {onSelectAll ? <VeitButton variant="ghost" title={texts.selectAll} onPress={onSelectAll} /> : null}
      {actions}
    </View>
  );
}
