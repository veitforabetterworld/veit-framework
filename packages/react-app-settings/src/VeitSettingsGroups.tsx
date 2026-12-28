import { veitAuthErrorText, VeitApiError } from '@veit/react-auth/core';
import { SPACE, useVeitTexts, useVeitUiLocale, VeitButton, VeitField, VeitList, VeitListItem, VeitPopup, VeitSelect, VeitSwitch, VeitText } from '@veit/ui';
import { useState } from 'react';
import { View } from 'react-native';
import type { VeitAppSettingsClient } from './client.js';
import { settingsTexts } from './texts.js';
import { draftOf, sameDraft, settingStored, type VeitSettingsField, type VeitSettingsGroup, type VeitSettingsPatch, type VeitSettingsValues } from './values.js';

type Props = {
  client: Pick<VeitAppSettingsClient, 'save' | 'reveal'>;
  groups: readonly VeitSettingsGroup[];
  values: VeitSettingsValues;
  onSaved: (values: VeitSettingsValues) => void;
  /** Text zu einem Fehlercode an einem Feld; sonst der allgemeine Fehlertext. */
  fieldErrorText?: (code: string) => string | undefined;
};

/** Einstellungen als Liste von Gruppen; eine Gruppe öffnet sich im Popup, Fehler des Servers stehen am Feld. */
export function VeitSettingsGroups({ groups, ...rest }: Props) {
  const [editing, setEditing] = useState<VeitSettingsGroup | null>(null);
  const [open, setOpen] = useState(false);
  const group = groups.find((entry) => entry.id === editing?.id) ?? editing;
  return (
    <>
      <VeitList>
        {groups.map((entry) => (
          <VeitListItem
            key={entry.id}
            title={entry.title}
            description={entry.summary?.(rest.values)}
            onPress={() => {
              setEditing(entry);
              setOpen(true);
            }}
          />
        ))}
      </VeitList>
      {group ? <GroupPopup key={group.id} {...rest} group={group} open={open} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function GroupPopup({ client, group, values, onSaved, fieldErrorText, open, onClose }: Omit<Props, 'groups'> & { group: VeitSettingsGroup; open: boolean; onClose: () => void }) {
  const locale = useVeitUiLocale();
  const [initial, setInitial] = useState(() => draftOf(group, values));
  const [draft, setDraft] = useState<VeitSettingsPatch>(initial);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Readonly<Record<string, string>>>({});
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      const fresh = draftOf(group, values);
      setInitial(fresh);
      setDraft(fresh);
      setError(null);
      setFieldErrors({});
    }
  }
  const dirty = !sameDraft(initial, draft);

  const save = async () => {
    setError(null);
    setFieldErrors({});
    try {
      // Ein nur angesehenes Geheimnis geht als „unverändert“ raus.
      onSaved(await client.save(Object.fromEntries(group.fields.map(({ key, kind }) => [key, kind === 'secret' && draft[key] === initial[key] ? '' : draft[key]!]))));
    } catch (cause) {
      const text = veitAuthErrorText(locale, cause);
      const byField = Object.entries((cause instanceof VeitApiError && cause.fieldErrors) || {}).filter(([key]) => key in draft);
      if (byField.length > 0) setFieldErrors(Object.fromEntries(byField.map(([key, code]) => [key, fieldErrorText?.(code) ?? text])));
      else setError(text);
      throw cause;
    }
  };
  const reveal = async (key: string) => {
    try {
      const value = await client.reveal(key);
      setInitial((before) => ({ ...before, [key]: value }));
      setDraft((before) => ({ ...before, [key]: value }));
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
      throw cause;
    }
  };
  return (
    <VeitPopup open={open} onClose={onClose} title={group.title} error={error} dirty={dirty} save={{ onSave: save }}>
      {group.description ? <VeitText tone="muted">{group.description}</VeitText> : null}
      {group.fields.map((field) => (
        <SettingsField
          key={field.key}
          field={field}
          value={draft[field.key] ?? null}
          stored={settingStored(values, field.key)}
          error={fieldErrors[field.key]}
          onChange={(value) => setDraft((before) => ({ ...before, [field.key]: value }))}
          onReveal={() => reveal(field.key)}
        />
      ))}
      {group.extra?.({ dirty })}
    </VeitPopup>
  );
}

function SettingsField({ field, value, stored, error, onChange, onReveal }: { field: VeitSettingsField; value: string | null; stored: boolean; error?: string; onChange: (value: string | null) => void; onReveal: () => Promise<void> }) {
  const texts = settingsTexts(useVeitUiLocale());
  const ui = useVeitTexts();
  const { label, hint } = field;
  if (field.kind === 'toggle') {
    return (
      <View style={{ gap: SPACE[1] }}>
        <VeitSwitch label={label} description={hint} value={value === '1'} onChange={(on) => onChange(on ? '1' : '0')} />
        {error ? <VeitText variant="small" tone="destructive">{error}</VeitText> : null}
      </View>
    );
  }
  if (field.kind === 'select') return <VeitSelect label={label} hint={hint} error={error} value={value} items={field.options} onChange={onChange} />;
  const input = { label, error, placeholder: field.placeholder, value: value ?? '', onChangeText: onChange, autoComplete: 'off', autoCorrect: false } as const;
  if (field.kind !== 'secret') return <VeitField {...input} hint={hint} inputMode={field.kind === 'number' ? 'numeric' : undefined} autoCapitalize="none" />;
  const cleared = value === null;
  return (
    <View style={{ gap: SPACE[2], alignItems: 'flex-start' }}>
      <VeitField
        {...input}
        password
        autoCapitalize="none"
        placeholder={stored && !cleared ? '••••••••' : field.placeholder}
        hint={cleared ? texts.cleared : stored ? texts.stored : hint}
        onReveal={stored && value === '' ? onReveal : undefined}
      />
      {stored ? <VeitButton variant="secondary" title={cleared ? texts.keep : ui.delete} label={`${cleared ? texts.keep : ui.delete}: ${label}`} onPress={() => onChange(cleared ? '' : null)} /> : null}
    </View>
  );
}
