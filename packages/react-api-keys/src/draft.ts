import type { VeitApiKey, VeitApiKeyInput } from './client.js';

/** Was ein Schlüssel in dieser App darf und wofür er gilt. */
export type VeitApiKeyScope = {
  /** Wählbare Rechte; leer mit `fixedPermissions`. */
  permissions: readonly { id: string; label: string; description?: string }[];
  /** Diese Rechte bekommt jeder Schlüssel, ohne Auswahl. */
  fixedPermissions?: readonly string[];
  resources: readonly { id: string; label: string }[];
  /** Jeder Schlüssel gilt für genau einen Eintrag aus `resources`. */
  single?: boolean;
};

export function draftOf(scope: VeitApiKeyScope, key: VeitApiKey | null): VeitApiKeyInput {
  const permissions = [...(scope.fixedPermissions ?? key?.permissions ?? scope.permissions.map(({ id }) => id))];
  const label = key?.label ?? '';
  if (!scope.single) return { label, permissions, all_resources: key?.all_resources ?? true, resources: key?.resources ?? [] };
  const own = scope.resources.find(({ id }) => id === key?.resources[0]) ?? scope.resources[0];
  return { label, permissions, all_resources: false, resources: own ? [own.id] : [] };
}

export const draftInput = (draft: VeitApiKeyInput): VeitApiKeyInput => ({ ...draft, label: draft.label.trim(), resources: draft.all_resources ? [] : draft.resources });

export const draftValid = (scope: VeitApiKeyScope, draft: VeitApiKeyInput): boolean => draft.label.trim() !== '' && draft.permissions.length > 0 && (!scope.single || draft.resources.length === 1);

export const toggled = (list: readonly string[], id: string, on: boolean): string[] => [...list.filter((other) => other !== id), ...(on ? [id] : [])];
