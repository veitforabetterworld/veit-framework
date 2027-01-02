import { Plus, X } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { type TextInput, View } from 'react-native';
import { SPACE, TARGET } from '../core/theme.js';
import { useVeitTexts } from '../core/VeitUiProvider.js';
import { VeitButton, VeitIconButton } from './VeitButton.js';
import { VeitCheckMark } from './VeitCheckMark.js';
import { VeitField } from './VeitField.js';
import { VeitPressable } from './VeitPressable.js';
import { VeitSortableList } from './VeitSortableList.js';

/**
 * Kurze Texte als Liste: tippen, abhaken, umsortieren, weglegen. Enter legt die nächste Zeile an. Der Stand gehört der
 * App: `onChange` bekommt immer die ganze Liste.
 */
export function VeitEditList<T extends { id: string | number; title: string; checked?: boolean }>({ label, items, onChange, create, addLabel, checkable, disabled, onCommit }: {
  /** Was eine Zeile ist, z. B. „Punkt“. */
  label: string;
  items: readonly T[];
  onChange: (items: T[]) => void;
  /** Neue Zeile mit eigener ID. */
  create: () => T;
  addLabel: string;
  checkable?: boolean;
  disabled?: boolean;
  /** Ein Text wurde verlassen, z. B. um sofort zu speichern. */
  onCommit?: () => void;
}) {
  const texts = useVeitTexts();
  const fields = useRef(new Map<string | number, ComponentRef<typeof TextInput>>()).current;
  const [fresh, setFresh] = useState<string | number | null>(null);
  const add = (after?: number) => {
    const row = create();
    setFresh(row.id);
    const at = after === undefined ? items.length : after + 1;
    onChange([...items.slice(0, at), row, ...items.slice(at)]);
  };
  const remove = (index: number) => onChange(items.filter((_, other) => other !== index));
  const patch = (id: T['id'], part: Partial<T>) => onChange(items.map((item) => (item.id === id ? { ...item, ...part } : item)));
  return (
    <View style={{ gap: SPACE[2] }}>
      <VeitSortableList
        disabled={disabled || items.length < 2}
        items={items.map((item, index) => ({ key: String(item.id), item: { item, index }, label: item.title || `${label} ${index + 1}` }))}
        onSort={({ rows }) => onChange(rows.map(({ item }) => item.item))}
        renderItem={({ item, index }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingVertical: 3 }}>
            {checkable ? (
              <VeitPressable role="checkbox" checked={item.checked ?? false} label={item.title || label} disabled={disabled} onPress={() => patch(item.id, { checked: !item.checked } as Partial<T>)} style={{ width: 36, minHeight: TARGET, alignItems: 'center', justifyContent: 'center' }}>
                <VeitCheckMark checked={item.checked ?? false} />
              </VeitPressable>
            ) : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <VeitField
                ref={(field) => void (field ? fields.set(item.id, field) : fields.delete(item.id))}
                label={`${label} ${index + 1}`}
                labelHidden
                value={item.title}
                disabled={disabled}
                autoFocus={item.id === fresh}
                submitBehavior="submit"
                onChangeText={(title) => patch(item.id, { title } as Partial<T>)}
                onBlur={onCommit}
                onSubmitEditing={() => item.title.trim() && add(index)}
                onKeyPress={({ nativeEvent }) => {
                  if (nativeEvent.key !== 'Backspace' || item.title !== '' || items.length < 2) return;
                  fields.get(items[Math.max(0, index - 1)]!.id)?.focus();
                  remove(index);
                }}
              />
            </View>
            {disabled ? null : <VeitIconButton icon={X} label={`${texts.delete}: ${item.title || label}`} onPress={() => remove(index)} />}
          </View>
        )}
      />
      {disabled ? null : <VeitButton variant="secondary" icon={Plus} title={addLabel} onPress={() => add()} />}
    </View>
  );
}
