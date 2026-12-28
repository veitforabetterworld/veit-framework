import { buildTagPickerOptions, tagColor, tagPickerOptionsById, type FieldTag } from '@veit/field-tags';
import { SPACE, useVeitPopup, useVeitTexts, useVeitUiLocale, VeitButton, VeitCheckbox, VeitColorDot, VeitEmptyState, VeitFormRow, VeitPopup, VeitSearchField } from '@veit/ui';
import { Pencil, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { tagTexts } from './texts.js';
import { VeitTagBadge } from './VeitTagBadges.js';

type Props = {
  label: string;
  /** Die Tags dieses Felds. */
  tags: readonly FieldTag[];
  value: readonly number[];
  onChange: (ids: number[]) => void;
  /** Nur einer: Tippen wählt und schließt. */
  single?: boolean;
  disabled?: boolean;
  /** Öffnet `VeitTagsEditor`; ohne Angabe gibt es den Knopf nicht. */
  onManage?: () => void;
};

const SEARCH_FROM = 8;

/** Feld mit gewählten Tags; „Hinzufügen“ öffnet die Auswahl mit Suche. */
export function VeitTagPicker(props: Props) {
  const { label, tags, value, onChange, single, disabled } = props;
  const texts = tagTexts(useVeitUiLocale());
  const [open, setOpen] = useState(false);
  const options = useMemo(() => buildTagPickerOptions([{ id: 0, tool_id: 0, name: '', sort_order: 0, allow_multiple: true, required: false }], tags.map((tag) => ({ ...tag, field_id: 0 }))), [tags]);
  const byId = useMemo(() => tagPickerOptionsById(options), [options]);
  const chosen = value.flatMap((id) => byId.get(id) ?? []);
  return (
    <VeitFormRow label={label}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE[2] }}>
        {chosen.map(({ id, path, hex_color }) => (
          <VeitTagBadge key={id} name={path} color={hex_color} remove={disabled ? undefined : { label: texts.remove.replace('{name}', path), onPress: () => onChange(value.filter((other) => other !== id)) }} />
        ))}
        {disabled ? null : <VeitButton variant="ghost" icon={single && chosen.length > 0 ? Pencil : Plus} title={single && chosen.length > 0 ? texts.change : texts.add} onPress={() => setOpen(true)} />}
      </View>
      <VeitPopup open={open} onClose={() => setOpen(false)} title={label}>
        <Choices {...props} options={options} />
      </VeitPopup>
    </VeitFormRow>
  );
}

function Choices({ options, value, onChange, single, onManage }: Props & { options: ReturnType<typeof buildTagPickerOptions> }) {
  const texts = tagTexts(useVeitUiLocale());
  const { noResults } = useVeitTexts();
  const { finish } = useVeitPopup();
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const rows = wanted ? options.filter(({ searchText }) => searchText.includes(wanted)) : options;
  return (
    <>
      {options.length >= SEARCH_FROM ? <VeitSearchField value={query} onChangeText={setQuery} /> : null}
      <View>
        {rows.map(({ id, name, path, depth, hex_color }) => (
          <VeitCheckbox
            key={id}
            label={wanted ? path : name}
            depth={wanted ? 0 : depth}
            value={value.includes(id)}
            trailing={<VeitColorDot color={tagColor({ hex_color })} />}
            onChange={(on) => {
              onChange(single ? (on ? [id] : []) : on ? [...value, id] : value.filter((other) => other !== id));
              if (single) finish();
            }}
          />
        ))}
      </View>
      {rows.length === 0 ? <VeitEmptyState title={options.length === 0 ? texts.empty : noResults} /> : null}
      {onManage ? <VeitButton variant="secondary" icon={Pencil} title={texts.manage} onPress={onManage} /> : null}
    </>
  );
}
