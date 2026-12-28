import { buildTagPickerOptions, tagColor, tagColorHexForIndex, type FieldTag } from '@veit/field-tags';
import { veitAuthErrorText } from '@veit/react-auth/core';
import { useVeitTexts, useVeitUiLocale, VeitAlert, VeitButton, VeitColorDot, VeitColorField, VeitEmptyState, VeitField, VeitListItem, VeitLoading, VeitPopup, VeitSelect, VeitSortableList } from '@veit/ui';
import { Plus } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { addTag, editTag, placeTag, removeTag, sameTags, tagBranch, type TagInput } from './draft.js';
import { tagTexts } from './texts.js';

const FIELD = { id: 0, tool_id: 0, name: '', sort_order: 0, allow_multiple: true, required: false };
const treeOf = (rows: readonly FieldTag[]) => buildTagPickerOptions([FIELD], rows.map((row) => ({ ...row, field_id: 0 })));

/**
 * Tags anlegen, umbenennen, färben, umsortieren und einrücken. Gespeichert wird alles auf einmal, z. B. mit
 * `saveNestedFieldTagTree(rows, before, mutations)` aus `@veit/field-tags`.
 */
export function VeitTagsEditor({ open, onClose, title, fieldId = 0, load, onSave, disabled }: { open: boolean; onClose: () => void; title: string; fieldId?: number; load: () => Promise<FieldTag[]>; onSave: (rows: FieldTag[], before: FieldTag[]) => Promise<unknown>; disabled?: boolean }) {
  const locale = useVeitUiLocale();
  const texts = tagTexts(locale);
  const { retry } = useVeitTexts();
  const [before, setBefore] = useState<FieldTag[] | null>(null);
  const [rows, setRows] = useState<FieldTag[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ tag: FieldTag | null; round: number }>({ tag: null, round: 0 });
  const [editOpen, setEditOpen] = useState(false);
  const source = useRef(load);
  source.current = load;
  const reload = useCallback(async () => {
    setBefore(null);
    setError(null);
    try {
      const tags = await source.current();
      setRows(tags);
      setBefore(tags);
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
    }
  }, [locale]);
  useEffect(() => {
    if (open) void reload();
  }, [open, reload]);
  const edit = (tag: FieldTag | null) => {
    setEditing(({ round }) => ({ tag, round: round + 1 }));
    setEditOpen(true);
  };
  return (
    <VeitPopup
      open={open}
      onClose={onClose}
      title={title}
      error={before ? error : null}
      dirty={before !== null && !sameTags(rows, before)}
      save={
        disabled || !before
          ? undefined
          : {
              onSave: async () => {
                setError(null);
                try {
                  await onSave(rows, before);
                } catch (cause) {
                  setError(veitAuthErrorText(locale, cause));
                  throw cause;
                }
              },
            }
      }
    >
      {before ? (
        <>
          {rows.length === 0 ? <VeitEmptyState title={texts.empty} /> : null}
          <VeitSortableList
            disabled={disabled}
            items={treeOf(rows).map(({ id, name, depth }) => ({ key: String(id), item: rows.find((row) => row.id === id)!, label: name, depth, range: [0, Infinity] as const }))}
            renderItem={(tag) => <VeitListItem title={tag.name} leading={<VeitColorDot color={tagColor(tag)} size={18} />} onPress={disabled ? undefined : () => edit(tag)} />}
            onSort={({ moved, parent, siblings }) => setRows(placeTag(rows, moved.id, parent?.id ?? null, siblings.map(({ id }) => id)))}
          />
          {disabled ? null : <VeitButton variant="secondary" icon={Plus} title={texts.create} onPress={() => edit(null)} />}
          <TagPopup
            key={editing.round}
            open={editOpen}
            onClose={() => setEditOpen(false)}
            rows={rows}
            tag={editing.tag}
            onSave={(input) => setRows(editing.tag ? editTag(rows, editing.tag.id, input) : addTag(rows, fieldId, input))}
            onRemove={() => setRows(removeTag(rows, editing.tag!.id))}
          />
        </>
      ) : error ? (
        <VeitAlert action={<VeitButton variant="secondary" title={retry} onPress={() => void reload()} />}>{error}</VeitAlert>
      ) : (
        <VeitLoading />
      )}
    </VeitPopup>
  );
}

function TagPopup({ open, onClose, rows, tag, onSave, onRemove }: { open: boolean; onClose: () => void; rows: readonly FieldTag[]; tag: FieldTag | null; onSave: (input: TagInput) => void; onRemove: () => void }) {
  const texts = tagTexts(useVeitUiLocale());
  const [initial] = useState<TagInput>(() => ({ name: tag?.name ?? '', hex_color: tag ? tagColor(tag) : tagColorHexForIndex(rows.length + 1), parent_id: tag?.parent_id ?? null }));
  const [input, setInput] = useState(initial);
  const [branch] = useState(() => (tag ? tagBranch(rows, tag.id) : new Set<number>()));
  const patch = (part: Partial<TagInput>) => setInput((before) => ({ ...before, ...part }));
  const parents = treeOf(rows).filter(({ id }) => !branch.has(id));
  return (
    <VeitPopup
      open={open}
      onClose={onClose}
      title={tag?.name ?? texts.create}
      dirty={tag ? JSON.stringify(input) !== JSON.stringify(initial) : input.name !== '' ? true : undefined}
      save={{ disabled: input.name.trim() === '', onSave: () => onSave(input) }}
      remove={tag ? { confirm: { title: texts.removeTitle.replace('{name}', tag.name), message: texts.removeMessage }, onRemove } : undefined}
    >
      <VeitField label={texts.name} value={input.name} maxLength={120} onChangeText={(name) => patch({ name })} />
      <VeitColorField label={texts.color} value={input.hex_color} onChange={(hex_color) => patch({ hex_color })} />
      {parents.length > 0 ? <VeitSelect label={texts.under} value={input.parent_id ?? 0} items={[{ value: 0, label: texts.top }, ...parents.map(({ id, path }) => ({ value: id, label: path }))]} onChange={(id) => patch({ parent_id: id || null })} /> : null}
    </VeitPopup>
  );
}
