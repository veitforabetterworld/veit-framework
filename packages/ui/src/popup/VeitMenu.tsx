import { Check, ChevronDown } from 'lucide-react-native';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { FlatList, View } from 'react-native';
import { VeitEmptyState, VeitListItem } from '../controls/VeitContent.js';
import { VeitFormRow, VeitSearchField } from '../controls/VeitField.js';
import { VeitPressable } from '../controls/VeitPressable.js';
import { SPACE, TARGET } from '../core/theme.js';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { PopupShell, useVeitPopup, type VeitAnchor } from './PopupShell.js';

export type VeitMenuItem = {
  key: string;
  label: string;
  description?: string;
  icon?: VeitIconType;
  onPress: () => void;
  selected?: boolean;
  destructive?: boolean;
  disabled?: boolean;
};

/** Knopf und Stelle, an der sein Menü aufgeht: `<VeitIconButton ref={ref} onPress={show} />`. */
export function useVeitMenuAnchor() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<VeitAnchor | null>(null);
  return {
    ref,
    anchor,
    open: anchor != null,
    show: () => ref.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height })),
    hide: () => setAnchor(null),
  };
}

/** Aktionen als Liste: neben dem Knopf, auf dem Handy als Blatt von unten. */
export function VeitMenu({ open, onClose, title, items, anchor }: { open: boolean; onClose: () => void; title: string; items: readonly VeitMenuItem[]; anchor?: VeitAnchor | null }) {
  return (
    <PopupShell open={open} onClose={onClose} title={title} anchor={anchor}>
      <MenuItems items={items} />
    </PopupShell>
  );
}

function MenuItems({ items }: { items: readonly VeitMenuItem[] }) {
  const { colors } = useVeitTheme();
  const { finish } = useVeitPopup();
  return (
    <View>
      {items.map(({ key, label, onPress, selected, ...item }) => (
        <VeitListItem
          key={key}
          {...item}
          title={label}
          selected={selected}
          trailing={selected ? <VeitIcon icon={Check} size={18} color={colors.primary} /> : <View />}
          onPress={() => {
            finish();
            onPress();
          }}
        />
      ))}
    </View>
  );
}

export type VeitPickerItem<T> = { value: T; label: string; description?: string; icon?: VeitIconType; leading?: ReactNode };

/** Ab so vielen Einträgen gibt es ein Suchfeld. */
const SEARCH_FROM = 8;
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/** Eins aus einer Liste wählen; die Wahl schließt. */
export function VeitPicker<T extends string | number>({ open, onClose, title, items, value, onSelect }: { open: boolean; onClose: () => void; title: string; items: readonly VeitPickerItem<T>[]; value?: T | null; onSelect: (value: T) => void }) {
  const texts = useVeitTexts();
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(open);
  if (shown !== open) {
    setShown(open);
    setQuery('');
  }
  const wanted = fold(query.trim());
  const rows = wanted ? items.filter((item) => fold(`${item.label} ${item.description ?? ''}`).includes(wanted)) : items;
  return (
    <PopupShell open={open} onClose={onClose} title={title} ownScroll subheader={items.length > SEARCH_FROM ? <VeitSearchField value={query} onChangeText={setQuery} /> : null}>
      <FlatList
        data={rows}
        keyExtractor={(item) => String(item.value)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<VeitEmptyState title={texts.noResults} />}
        renderItem={({ item }) => <PickerRow item={item} selected={item.value === value} onSelect={onSelect} />}
      />
    </PopupShell>
  );
}

function PickerRow<T>({ item: { value, label, ...item }, selected, onSelect }: { item: VeitPickerItem<T>; selected: boolean; onSelect: (value: T) => void }) {
  const { colors } = useVeitTheme();
  const { finish } = useVeitPopup();
  return (
    <VeitListItem
      {...item}
      title={label}
      selected={selected}
      trailing={selected ? <VeitIcon icon={Check} size={18} color={colors.primary} /> : <View />}
      onPress={() => {
        finish();
        onSelect(value);
      }}
    />
  );
}

/** Auswahlfeld im Formular; öffnet die Liste als Popup. */
export function VeitSelect<T extends string | number>({ label, hint, error, value, items, onChange, placeholder, disabled }: { label: string; hint?: string; error?: string | null; value: T | null; items: readonly VeitPickerItem<T>[]; onChange: (value: T) => void; placeholder?: string; disabled?: boolean }) {
  const { colors } = useVeitTheme();
  const [open, setOpen] = useState(false);
  const chosen = items.find((item) => item.value === value);
  return (
    <VeitFormRow label={label} hint={hint} error={error}>
      <VeitPressable
        label={`${label}: ${chosen?.label ?? placeholder ?? ''}`}
        expanded={open}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{ minHeight: TARGET, paddingHorizontal: SPACE[3], flexDirection: 'row', alignItems: 'center', gap: SPACE[2], borderWidth: 1, borderColor: error ? colors.destructive : colors.border, backgroundColor: colors.card }}
      >
        {chosen?.leading ?? (chosen?.icon ? <VeitIcon icon={chosen.icon} size={18} /> : null)}
        <VeitText lines={1} tone={chosen ? 'default' : 'muted'} style={{ flex: 1, fontSize: 16 }}>
          {chosen?.label ?? placeholder ?? ''}
        </VeitText>
        <VeitIcon icon={ChevronDown} size={18} color={colors.mutedForeground} />
      </VeitPressable>
      <VeitPicker open={open} onClose={() => setOpen(false)} title={label} items={items} value={value} onSelect={onChange} />
    </VeitFormRow>
  );
}
