import { buildTagPickerOptions, tagColor } from '@veit/field-tags';
import { useVeitUiLocale, VeitFilterChips, VeitSelect } from '@veit/ui';
import { tagTexts } from './texts.js';

const ALL = 0;
/** Ab so vielen Einträgen eine Liste statt Knöpfe. */
const LIST_FROM = 13;

/** Eine Liste nach einem Tag filtern, in `VeitFilterBar` als `chips` oder in den weiteren Filtern (`select`). */
export function VeitTagFilter({ label, options, value, onChange, select }: { label: string; options: ReturnType<typeof buildTagPickerOptions>; value: number | null; onChange: (tagId: number | null) => void; select?: boolean }) {
  const texts = tagTexts(useVeitUiLocale());
  const change = (id: number) => onChange(id === ALL ? null : id);
  if (select || options.length >= LIST_FROM) {
    return <VeitSelect label={label} value={value ?? ALL} onChange={change} items={[{ value: ALL, label: texts.all }, ...options.map(({ id, path }) => ({ value: id, label: path }))]} />;
  }
  return <VeitFilterChips label={label} value={value ?? ALL} onChange={change} options={[{ value: ALL, label: texts.all }, ...options.map(({ id, path, hex_color }) => ({ value: id, label: path, color: tagColor({ hex_color }) }))]} />;
}
