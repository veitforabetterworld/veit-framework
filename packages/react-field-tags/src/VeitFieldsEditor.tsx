import type { FieldDef } from '@veit/field-tags';
import { veitAuthErrorText } from '@veit/react-auth/core';
import { useVeitUiLocale, VeitButton, VeitEmptyState, VeitField, VeitIconButton, VeitList, VeitListItem, VeitPopup, VeitSwitch } from '@veit/ui';
import { Plus, Tags } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { tagTexts } from './texts.js';

export type VeitFieldInput = Pick<FieldDef, 'name' | 'allow_multiple' | 'required'>;

/** Eigene Felder eines Bereichs: anlegen, ändern, löschen; `onManage` öffnet die Einträge eines Felds (`VeitTagsEditor`). */
export function VeitFieldsEditor({ fields, onSave, onRemove, onManage, disabled }: {
  fields: readonly FieldDef[];
  /** `field` fehlt beim Anlegen. */
  onSave: (input: VeitFieldInput, field: FieldDef | null) => Promise<unknown>;
  onRemove: (field: FieldDef) => Promise<unknown>;
  onManage: (field: FieldDef) => void;
  disabled?: boolean;
}) {
  const texts = tagTexts(useVeitUiLocale());
  const [edited, setEdited] = useState<{ field: FieldDef | null; round: number }>({ field: null, round: 0 });
  const [open, setOpen] = useState(false);
  const edit = (field: FieldDef | null) => {
    setEdited(({ round }) => ({ field, round: round + 1 }));
    setOpen(true);
  };
  return (
    <>
      {fields.length === 0 ? (
        <VeitEmptyState title={texts.fieldsEmpty} />
      ) : (
        <VeitList>
          {fields.map((field) => (
            <VeitListItem
              key={field.id}
              title={field.name}
              description={[field.allow_multiple ? texts.multiple : null, field.required ? texts.required : null].filter(Boolean).join(' · ') || undefined}
              onPress={disabled ? undefined : () => edit(field)}
              trailing={disabled ? <View /> : <VeitIconButton icon={Tags} label={`${texts.manage}: ${field.name}`} onPress={() => onManage(field)} />}
            />
          ))}
        </VeitList>
      )}
      {disabled ? null : <VeitButton variant="secondary" icon={Plus} title={texts.fieldCreate} onPress={() => edit(null)} />}
      <FieldPopup key={edited.round} open={open} onClose={() => setOpen(false)} field={edited.field} onSave={onSave} onRemove={onRemove} />
    </>
  );
}

function FieldPopup({ open, onClose, field, onSave, onRemove }: { open: boolean; onClose: () => void; field: FieldDef | null; onSave: (input: VeitFieldInput, field: FieldDef | null) => Promise<unknown>; onRemove: (field: FieldDef) => Promise<unknown> }) {
  const locale = useVeitUiLocale();
  const texts = tagTexts(locale);
  const [initial] = useState<VeitFieldInput>(() => ({ name: field?.name ?? '', allow_multiple: field?.allow_multiple ?? true, required: field?.required ?? false }));
  const [input, setInput] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
      throw cause;
    }
  };
  const changed = JSON.stringify(input) !== JSON.stringify(initial);
  return (
    <VeitPopup
      open={open}
      onClose={onClose}
      title={field?.name ?? texts.fieldCreate}
      error={error}
      dirty={field || changed ? changed : undefined}
      save={{ disabled: input.name.trim() === '', onSave: () => run(() => onSave({ ...input, name: input.name.trim() }, field)) }}
      remove={field ? { onRemove: () => run(() => onRemove(field)), confirm: { title: texts.removeTitle.replace('{name}', field.name), message: texts.fieldRemoveMessage } } : undefined}
    >
      <VeitField label={texts.name} value={input.name} onChangeText={(name) => setInput({ ...input, name })} autoFocus={!field} />
      <VeitSwitch label={texts.multiple} value={input.allow_multiple} onChange={(allow_multiple) => setInput({ ...input, allow_multiple })} />
      <VeitSwitch label={texts.required} value={input.required} onChange={(required) => setInput({ ...input, required })} />
    </VeitPopup>
  );
}
