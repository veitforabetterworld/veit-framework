import { SPACE, useVeitUiLocale, VeitSelect, type VeitIconType } from '@veit/ui';
import { View } from 'react-native';
import { VeitPersonList, type VeitPerson } from './VeitPersonList.js';
import { VeitAddPeople } from './VeitPersonPicker.js';
import { veitGroupsTextsFor } from './veitGroupsTexts.js';

/**
 * Wer etwas darf: ein Modus (alle, Admins …) oder ausgewählte Personen. `peopleMode` ist der Modus mit Personen, `people`
 * sind die zu `value.ids` bekannten; die letzte Person lässt sich nicht herausnehmen.
 */
export function VeitAudience<Mode extends string | number>({ label, hint, modes, peopleMode, value, onChange, people, load, currentUserId, disabled }: {
  label: string;
  hint?: string;
  modes: readonly { value: Mode; label: string; description?: string; icon?: VeitIconType }[];
  peopleMode: Mode;
  value: { mode: Mode; ids: readonly number[] };
  onChange: (value: { mode: Mode; ids: number[] }) => void;
  people: readonly VeitPerson[];
  load: (query: string) => Promise<readonly VeitPerson[]>;
  currentUserId?: number | null;
  disabled?: boolean;
}) {
  const texts = veitGroupsTextsFor(useVeitUiLocale());
  const { mode, ids } = value;
  const change = (next: readonly number[]) => onChange({ mode, ids: [...new Set(next)] });
  const listed = ids.map((id) => people.find((person) => person.id === id) ?? { id, name: `#${id}` });
  return (
    <View style={{ gap: SPACE[2] }}>
      <VeitSelect label={label} hint={hint} value={mode} items={modes} disabled={disabled} onChange={(next) => onChange({ mode: next, ids: next !== peopleMode ? [] : ids.length > 0 || currentUserId == null ? [...ids] : [currentUserId] })} />
      {mode === peopleMode ? (
        <>
          <VeitPersonList people={listed} currentUserId={currentUserId} disabled={disabled} empty={texts.chooseSomeone} onRemove={ids.length > 1 ? ({ id }) => change(ids.filter((other) => other !== id)) : undefined} />
          <VeitAddPeople load={load} exclude={ids} currentUserId={currentUserId} disabled={disabled} onPick={(added) => change([...ids, ...added.map(({ id }) => id)])} />
        </>
      ) : null}
    </View>
  );
}
