import type { VeitGroupLike } from '@veit/groups/tree';
import { useVeitTexts, useVeitUiLocale, VeitCheckbox, VeitFormRow, VeitSearchField, VeitText } from '@veit/ui';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { veitGroupPickerRows, veitToggleGroupId } from './veitGroupsLogic.js';
import { veitGroupsTextsFor } from './veitGroupsTexts.js';

/** Ab so vielen Gruppen erscheint ein Suchfeld. */
const SEARCH_FROM = 8;

/** Mehrfachauswahl aus den eigenen Gruppen, Untergruppen eingerückt; Treffer der Suche zeigen ihre Elterngruppen mit. */
export function VeitGroupPicker<G extends VeitGroupLike>({ groups, value, onChange, label, trailing, disabled }: { groups: readonly G[]; value: readonly string[]; onChange: (ids: string[]) => void; label?: string; trailing?: (group: G, selected: boolean) => ReactNode; disabled?: boolean }) {
  const texts = veitGroupsTextsFor(useVeitUiLocale());
  const { noResults } = useVeitTexts();
  const [query, setQuery] = useState('');
  const rows = veitGroupPickerRows(groups, query);
  return (
    <VeitFormRow label={label ?? texts.myGroups}>
      {groups.length >= SEARCH_FROM ? <VeitSearchField value={query} onChangeText={setQuery} /> : null}
      <View>
        {rows.map(({ group, depth }) => {
          const selected = value.includes(group.id);
          return <VeitCheckbox key={group.id} label={group.name} depth={Math.min(depth, 4)} value={selected} disabled={disabled} trailing={trailing?.(group, selected)} onChange={(on) => onChange(veitToggleGroupId(value, group.id, on))} />;
        })}
      </View>
      {rows.length === 0 ? <VeitText tone="muted">{groups.length === 0 ? texts.noGroups : noResults}</VeitText> : null}
    </VeitFormRow>
  );
}
