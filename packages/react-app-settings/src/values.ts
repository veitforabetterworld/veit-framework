import type { VeitPickerItem } from '@veit/ui';
import type { ReactNode } from 'react';

/** Wert einer Einstellung; von einem Geheimnis kommt nur, ob eines gespeichert ist. */
export type VeitSettingsValues = Record<string, string | { stored: boolean }>;

/** Zum Speichern: der Text; bei einem Geheimnis behält '' das gespeicherte und `null` löscht es. */
export type VeitSettingsPatch = Record<string, string | null>;

type FieldBase = { key: string; label: string; hint?: string };
export type VeitSettingsField =
  | (FieldBase & { kind: 'text' | 'number' | 'secret'; placeholder?: string })
  /** Gespeichert als '1' oder '0'; `defaultOn`, solange nichts gespeichert ist. */
  | (FieldBase & { kind: 'toggle'; defaultOn?: boolean })
  | (FieldBase & { kind: 'select'; options: readonly VeitPickerItem<string>[] });

export type VeitSettingsGroup = {
  id: string;
  title: string;
  description?: string;
  fields: readonly VeitSettingsField[];
  /** Zeile unter dem Titel in der Liste, z. B. „mail.example.org:587“. */
  summary?: (values: VeitSettingsValues) => string;
  /** Unter den Feldern, z. B. ein Knopf zum Testen; `dirty` bei ungespeicherten Änderungen. */
  extra?: (state: { dirty: boolean }) => ReactNode;
};

/** Text eines Werts, '' bei einem Geheimnis. */
export function veitSettingText(values: VeitSettingsValues, key: string): string {
  const value = values[key];
  return typeof value === 'string' ? value : '';
}

export function settingStored(values: VeitSettingsValues, key: string): boolean {
  const value = values[key];
  return typeof value === 'object' && value.stored;
}

export function draftOf(group: VeitSettingsGroup, values: VeitSettingsValues): VeitSettingsPatch {
  return Object.fromEntries(
    group.fields.map((field) => {
      const text = veitSettingText(values, field.key);
      if (field.kind !== 'toggle') return [field.key, text];
      return [field.key, (text === '' ? field.defaultOn : text === '1') ? '1' : '0'];
    }),
  );
}

export const sameDraft = (a: VeitSettingsPatch, b: VeitSettingsPatch): boolean => Object.keys(a).every((key) => a[key] === b[key]);
