import { useState, type ReactNode } from 'react';
import type { VeitGroupLike } from '@veit/groups/tree';
import { useVeitWidthAtLeast, VeitCheckbox, VeitSearchInput } from '@veit/react-controls';

import { veitGroupPickerRows, veitToggleGroupId } from './veitGroupsLogic.js';
import { veitGroupsFormat, veitGroupsTextsFor, type VeitGroupsTexts } from './veitGroupsTexts.js';

/** Ab so vielen Gruppen zeigt die Auswahl ein Suchfeld. */
export const VEIT_GROUP_PICKER_SEARCH_FROM = 8;
/** Ab dieser Breite (px) rückt eine Ebene 24 px ein, darunter 16 px. */
export const VEIT_GROUP_PICKER_WIDE_INDENT_PX = 360;

const INDENT_WIDE = ['', 'pl-6', 'pl-12', 'pl-18', 'pl-24'] as const;
const INDENT_NARROW = ['', 'pl-4', 'pl-8', 'pl-12', 'pl-16'] as const;

export type VeitGroupPickerProps<G extends VeitGroupLike = VeitGroupLike> = {
  /** „Meine Gruppen“ (z. B. aus `GET /groups/me` des Dienstes); Untergruppen erscheinen eingerückt. */
  groups: readonly G[];
  /** Gewählte Gruppen-IDs. */
  value: readonly string[];
  onChange: (ids: string[]) => void;
  /** Überschrift; Standard `texts.myGroups`. */
  label?: ReactNode;
  /** Inhalt am Ende einer Zeile (z. B. Heimatgruppe in `VeitShareTarget`). */
  aside?: (group: G, selected: boolean) => ReactNode;
  disabled?: boolean;
  locale?: string;
  texts?: Partial<VeitGroupsTexts>;
  className?: string;
};

/**
 * Mehrfachauswahl aus den eigenen Gruppen als Baum (Untergruppen eingerückt, Geschwister nach Name). Ab
 * `VEIT_GROUP_PICKER_SEARCH_FROM` Gruppen mit Suchfeld; Treffer zeigen ihre Elterngruppen als Kontext. Echte
 * Kontrollkästchen (Tastatur, Screenreader), Zeilen ≥ 44 px auf Touch. Die Einrückung richtet sich nach der gemessenen
 * Breite.
 */
export function VeitGroupPicker<G extends VeitGroupLike = VeitGroupLike>({
  groups,
  value,
  onChange,
  label,
  aside,
  disabled = false,
  locale,
  texts: overrides,
  className = '',
}: VeitGroupPickerProps<G>) {
  const texts = veitGroupsTextsFor(locale, overrides);
  const [query, setQuery] = useState('');
  const { ref, atLeast: wide } = useVeitWidthAtLeast<HTMLFieldSetElement>(VEIT_GROUP_PICKER_WIDE_INDENT_PX);
  const searchable = groups.length >= VEIT_GROUP_PICKER_SEARCH_FROM;
  const rows = veitGroupPickerRows(groups, searchable ? query : '');
  const selected = new Set(value);
  const indent = wide ? INDENT_WIDE : INDENT_NARROW;

  return (
    <fieldset ref={ref} className={`flex min-w-0 flex-col gap-2 ${className}`.trim()} disabled={disabled}>
      <legend className="mb-2 flex w-full items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{label ?? texts.myGroups}</span>
        <span className="shrink-0 text-xs font-normal text-muted-foreground" aria-live="polite">
          {value.length > 0 ? veitGroupsFormat(texts.selectedCount, { count: value.length }) : ''}
        </span>
      </legend>
      {searchable ? (
        <VeitSearchInput value={query} onChange={setQuery} texts={{ search: texts.search, clearSearch: texts.clearSearch }} locale={locale} />
      ) : null}
      {groups.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">{texts.noGroups}</p>
      ) : rows.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground" role="status">
          {texts.noMatch}
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col overflow-y-auto">
          {rows.map(({ group, depth }) => {
            const isSelected = selected.has(group.id);
            const extra = aside?.(group, isSelected);
            return (
              <li key={group.id} className={`flex min-w-0 items-center gap-2 ${indent[Math.min(depth, indent.length - 1)]}`.trim()}>
                <VeitCheckbox
                  className="min-w-0 flex-1"
                  checked={isSelected}
                  disabled={disabled}
                  onCheckedChange={(checked) => onChange(veitToggleGroupId(value, group.id, checked))}
                  label={<span className="break-words">{group.name}</span>}
                />
                {extra != null && extra !== false ? <span className="flex shrink-0 items-center">{extra}</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
