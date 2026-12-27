import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVeitPopupHistory } from '@veit/react-dialog';
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';

import { useVeitFit } from './useVeitFit.js';
import { VeitDataTableHeaderCell } from './VeitDataTableHeaderCell.js';
import {
  resolveVeitDataTableLevel,
  resolveVeitDataTableRoles,
  toggleVeitDataTableSelectAll,
  veitDataTableSelectionState,
  VEIT_DATA_TABLE_MEASURE_ROWS,
  type VeitDataTableLevel,
  type VeitDataTablePriority,
  type VeitDataTableRole,
} from './veitDataTableLayout.js';
import {
  veitDataTableTextsFor,
  type VeitDataTableLabels,
  type VeitDataTablePaginationLabels,
  type VeitDataTableTexts,
} from './veitDataTableTexts.js';
import { useVeitInFrame } from './veitFrame.js';
import { VeitFilterBarInternal } from './VeitFilterBar.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { VeitMetaParts, type VeitMetaPart } from './VeitListItem.js';

export type { VeitDataTableLabels, VeitDataTablePaginationLabels, VeitDataTableTexts };

export type VeitDataTableFilterOption = {
  value: string;
  label: ReactNode;
};

export type VeitDataTableColumn<T> = {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  sortValue?: (row: T) => string | number | null | undefined;
  filterable?: boolean;
  /**
   * `text` (Standard): Freitext-Teilstring über `filterValue`.
   * `enum` / `tags`: Mehrfachauswahl über `filterOptions` und exakter Abgleich mit `filterMatchValue`.
   * `dateRange`: Von/bis-Datumsfilter über `filterMatchValue` (YYYY-MM-DD); optional leere Werte.
   * `numberRange`: Von/bis-Zahlenfilter über `filterMatchValue`; Eingabe in Anzeigeeinheiten, optional `filterNumberDivisor`.
   */
  filterType?: 'text' | 'enum' | 'tags' | 'dateRange' | 'numberRange';
  filterOptions?: VeitDataTableFilterOption[];
  /** Für `enum` / `tags` / `dateRange` / `numberRange`: Rohwert(e) der Zeile zum Abgleich. */
  filterMatchValue?: (row: T) => string | number | null | undefined | readonly string[];
  /** Für `dateRange` / `numberRange`: Chip zum Filtern auf leere/null-Werte (z. B. „offen“). */
  filterAllowEmpty?: boolean;
  /** Für `dateRange` / `numberRange` mit `filterAllowEmpty`: Beschriftung des Leer-Chips (Fallback: `labels.filterEmptyOnly`). */
  filterEmptyLabel?: ReactNode;
  /**
   * Für `numberRange`: Eingabewerte (z. B. Euro) mit diesem Faktor in Rohwerte umrechnen
   * (z. B. `100` wenn `filterMatchValue` Cent liefert).
   */
  filterNumberDivisor?: number;
  /** Für `numberRange`: `step`-Attribut der Zahleneingaben (Standard: `0.01` bei Divisor 100, sonst `any`). */
  filterNumberStep?: string;
  /** Optional: gewählte Filterwerte vor dem Abgleich erweitern (z. B. Tag-Nachfahren). */
  filterExpandSelected?: (selected: string[]) => string[];
  /** Für Textsuche in der Ergebnismenge (nach Filter aller Spalten, clientseitig). */
  filterValue?: (row: T) => string;
  align?: 'left' | 'center' | 'right';
  /**
   * Wichtigkeit (Standard `1`). Passt die Tabelle nicht, verschwinden zuerst Spalten mit `3`; ihr Wert steht dann unter
   * dem Titel. Reicht das nicht, wird die Tabelle zur Kartenliste (bzw. scrollt mit `narrow="scroll"`).
   */
  priority?: VeitDataTablePriority;
  /**
   * Platz in der Kartenansicht: `title` (oben, Standard: erste Spalte ohne Rolle), `subtitle` (darunter), `meta`
   * (Standard; Teile mit „·“, mit dem Spaltenkopf als Bezeichnung, wenn er Text ist), `badge` und `actions` (Fuß,
   * immer sichtbar), `amount` (rechts neben dem Titel).
   */
  role?: VeitDataTableRole;
  thClassName?: string;
  tdClassName?: string;
};

type DateRangeFilterState = {
  from: string;
  to: string;
  emptyOnly: boolean;
};

type NumberRangeFilterState = {
  from: string;
  to: string;
  emptyOnly: boolean;
};

export type VeitDataTablePagination =
  | {
      mode?: 'client';
      pageSize: number;
      /** Standard: `texts.pagination`. */
      labels?: VeitDataTablePaginationLabels;
    }
  | {
      mode: 'server';
      pageSize: number;
      /** Standard: `texts.pagination`. */
      labels?: VeitDataTablePaginationLabels;
      totalCount: number;
      pageIndex: number;
      onPageChange: (pageIndex: number) => void;
    };

function isServerPagination(p: VeitDataTablePagination | undefined): p is Extract<
  VeitDataTablePagination,
  { mode: 'server' }
> {
  return p != null && p.mode === 'server';
}

function compareSort(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  dir: 'asc' | 'desc',
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  let c = 0;
  if (typeof a === 'number' && typeof b === 'number') {
    c = a - b;
  } else {
    c = String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  }
  return dir === 'asc' ? c : -c;
}

function parseMultiFilter(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

function serializeMultiFilter(selected: string[]): string {
  return selected.join(',');
}

function parseDateRangeFilter(raw: string): DateRangeFilterState {
  if (!raw.trim()) return { from: '', to: '', emptyOnly: false };
  try {
    const parsed = JSON.parse(raw) as Partial<DateRangeFilterState>;
    if (parsed != null && typeof parsed === 'object') {
      return {
        from: typeof parsed.from === 'string' ? parsed.from : '',
        to: typeof parsed.to === 'string' ? parsed.to : '',
        emptyOnly: Boolean(parsed.emptyOnly),
      };
    }
  } catch {
    /* legacy / invalid */
  }
  return { from: '', to: '', emptyOnly: false };
}

function serializeDateRangeFilter(state: DateRangeFilterState): string {
  if (!state.from && !state.to && !state.emptyOnly) return '';
  return JSON.stringify(state);
}

function dateRangeFilterActive(state: DateRangeFilterState): boolean {
  return state.from !== '' || state.to !== '' || state.emptyOnly;
}

function parseNumberBound(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function parseNumberRangeFilter(raw: string): NumberRangeFilterState {
  if (!raw.trim()) return { from: '', to: '', emptyOnly: false };
  try {
    const parsed = JSON.parse(raw) as {
      from?: number | string | null;
      to?: number | string | null;
      emptyOnly?: boolean;
    };
    if (parsed != null && typeof parsed === 'object') {
      return {
        from:
          parsed.from != null && parsed.from !== '' && Number.isFinite(Number(parsed.from))
            ? String(parsed.from)
            : '',
        to:
          parsed.to != null && parsed.to !== '' && Number.isFinite(Number(parsed.to))
            ? String(parsed.to)
            : '',
        emptyOnly: Boolean(parsed.emptyOnly),
      };
    }
  } catch {
    /* legacy / invalid */
  }
  return { from: '', to: '', emptyOnly: false };
}

function serializeNumberRangeFilter(state: NumberRangeFilterState): string {
  const from = parseNumberBound(state.from);
  const to = parseNumberBound(state.to);
  if (from == null && to == null && !state.emptyOnly) return '';
  return JSON.stringify({ from, to, emptyOnly: state.emptyOnly });
}

function numberRangeFilterActive(state: NumberRangeFilterState): boolean {
  return parseNumberBound(state.from) != null || parseNumberBound(state.to) != null || state.emptyOnly;
}

function normalizeNumberFilterValue(
  matchRaw: string | number | null | undefined | readonly string[],
): number | null {
  if (matchRaw == null) return null;
  if (typeof matchRaw === 'number') {
    return Number.isFinite(matchRaw) ? matchRaw : null;
  }
  if (Array.isArray(matchRaw)) {
    const first = matchRaw[0];
    if (first == null || first === '') return null;
    const n = Number(first);
    return Number.isFinite(n) ? n : null;
  }
  const trimmed = String(matchRaw).trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function numberRangeBoundToRaw(bound: number | null, divisor: number): number | null {
  if (bound == null) return null;
  if (divisor === 1) return bound;
  return Math.round(bound * divisor);
}

function normalizeDateFilterValue(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 10);
}

function columnFilterActive(
  filterable: boolean | undefined,
  filterType: VeitDataTableColumn<unknown>['filterType'],
  raw: string,
): boolean {
  if (!filterable) return false;
  const type = filterType ?? 'text';
  if (type === 'enum' || type === 'tags') {
    return parseMultiFilter(raw).length > 0;
  }
  if (type === 'dateRange') {
    return dateRangeFilterActive(parseDateRangeFilter(raw));
  }
  if (type === 'numberRange') {
    return numberRangeFilterActive(parseNumberRangeFilter(raw));
  }
  return raw.trim() !== '';
}

function applyColumnFilters<T>(
  rows: T[],
  columns: VeitDataTableColumn<T>[],
  filters: Record<string, string>,
): T[] {
  return rows.filter((row) => {
    for (const col of columns) {
      if (!col.filterable) continue;
      const raw = filters[col.id] ?? '';
      const filterType = col.filterType ?? 'text';

      if (filterType === 'text') {
        if (!col.filterValue) continue;
        const q = raw.trim().toLowerCase();
        if (q === '') continue;
        const v = (col.filterValue(row) ?? '').toLowerCase();
        if (!v.includes(q)) return false;
        continue;
      }

      if (filterType === 'enum' || filterType === 'tags') {
        let selected = parseMultiFilter(raw);
        if (selected.length === 0) continue;
        if (col.filterExpandSelected) {
          selected = col.filterExpandSelected(selected);
        }
        const matchRaw = col.filterMatchValue?.(row);
        const matchValues =
          matchRaw == null
            ? []
            : Array.isArray(matchRaw)
              ? matchRaw.map(String)
              : [String(matchRaw)];
        if (!matchValues.some((v) => selected.includes(v))) return false;
        continue;
      }

      if (filterType === 'dateRange') {
        const { from, to, emptyOnly } = parseDateRangeFilter(raw);
        if (!from && !to && !emptyOnly) continue;
        const matchRaw = col.filterMatchValue?.(row);
        const dateStr = Array.isArray(matchRaw)
          ? normalizeDateFilterValue(matchRaw[0] as string | null | undefined)
          : normalizeDateFilterValue(matchRaw as string | null | undefined);
        const isEmpty = dateStr == null;
        if (emptyOnly) {
          if (!isEmpty) return false;
          continue;
        }
        if (isEmpty) return false;
        if (from && dateStr < from) return false;
        if (to && dateStr > to) return false;
        continue;
      }

      if (filterType === 'numberRange') {
        const { from, to, emptyOnly } = parseNumberRangeFilter(raw);
        const fromBound = parseNumberBound(from);
        const toBound = parseNumberBound(to);
        if (fromBound == null && toBound == null && !emptyOnly) continue;
        const matchRaw = col.filterMatchValue?.(row);
        const numValue = normalizeNumberFilterValue(
          matchRaw == null
            ? null
            : Array.isArray(matchRaw)
              ? matchRaw
              : matchRaw,
        );
        const isEmpty = numValue == null;
        if (emptyOnly) {
          if (!isEmpty) return false;
          continue;
        }
        if (isEmpty) return false;
        const divisor = col.filterNumberDivisor ?? 1;
        const fromRaw = numberRangeBoundToRaw(fromBound, divisor);
        const toRaw = numberRangeBoundToRaw(toBound, divisor);
        if (fromRaw != null && numValue < fromRaw) return false;
        if (toRaw != null && numValue > toRaw) return false;
      }
    }
    return true;
  });
}

type VeitDataTableOptionFilterProps = {
  options: VeitDataTableFilterOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  clearLabel: string;
  onClear: () => void;
};

type VeitDataTableDateRangeFilterProps = {
  state: DateRangeFilterState;
  onChange: (state: DateRangeFilterState) => void;
  allowEmpty: boolean;
  emptyLabel: ReactNode;
  fromLabel: string;
  toLabel: string;
  clearLabel: string;
  onClear: () => void;
};

type VeitDataTableNumberRangeFilterProps = {
  state: NumberRangeFilterState;
  onChange: (state: NumberRangeFilterState) => void;
  allowEmpty: boolean;
  emptyLabel: ReactNode;
  fromLabel: string;
  toLabel: string;
  clearLabel: string;
  step: string;
  onClear: () => void;
};

function VeitDataTableNumberRangeFilter({
  state,
  onChange,
  allowEmpty,
  emptyLabel,
  fromLabel,
  toLabel,
  clearLabel,
  step,
  onClear,
}: VeitDataTableNumberRangeFilterProps) {
  const active = numberRangeFilterActive(state);

  return (
    <>
      {allowEmpty ? (
        <button
          type="button"
          className={`mb-2 rounded-full border px-2.5 py-1 text-xs transition-colors ${
            state.emptyOnly
              ? 'border-primary bg-primary/10 font-medium text-primary'
              : 'border-border/70 text-muted-foreground hover:border-border hover:text-foreground'
          }`}
          onClick={() =>
            onChange({
              ...state,
              emptyOnly: !state.emptyOnly,
              from: !state.emptyOnly ? '' : state.from,
              to: !state.emptyOnly ? '' : state.to,
            })
          }
        >
          {emptyLabel}
        </button>
      ) : null}
      <div className={`space-y-2 ${state.emptyOnly ? 'pointer-events-none opacity-50' : ''}`}>
        <label className="block space-y-1">
          <span className="text-xs text-muted-foreground">{fromLabel}</span>
          <input
            type="number"
            className="input w-full text-sm tabular-nums"
            value={state.from}
            step={step}
            onChange={(e) => onChange({ ...state, from: e.target.value, emptyOnly: false })}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted-foreground">{toLabel}</span>
          <input
            type="number"
            className="input w-full text-sm tabular-nums"
            value={state.to}
            step={step}
            min={state.from || undefined}
            onChange={(e) => onChange({ ...state, to: e.target.value, emptyOnly: false })}
          />
        </label>
      </div>
      {active ? (
        <button
          type="button"
          className="mt-2 text-xs text-muted-foreground underline hover:text-foreground"
          onClick={onClear}
        >
          {clearLabel}
        </button>
      ) : null}
    </>
  );
}

function VeitDataTableDateRangeFilter({
  state,
  onChange,
  allowEmpty,
  emptyLabel,
  fromLabel,
  toLabel,
  clearLabel,
  onClear,
}: VeitDataTableDateRangeFilterProps) {
  const active = dateRangeFilterActive(state);

  return (
    <>
      {allowEmpty ? (
        <button
          type="button"
          className={`mb-2 rounded-full border px-2.5 py-1 text-xs transition-colors ${
            state.emptyOnly
              ? 'border-primary bg-primary/10 font-medium text-primary'
              : 'border-border/70 text-muted-foreground hover:border-border hover:text-foreground'
          }`}
          onClick={() =>
            onChange({
              ...state,
              emptyOnly: !state.emptyOnly,
              from: !state.emptyOnly ? '' : state.from,
              to: !state.emptyOnly ? '' : state.to,
            })
          }
        >
          {emptyLabel}
        </button>
      ) : null}
      <div className={`space-y-2 ${state.emptyOnly ? 'pointer-events-none opacity-50' : ''}`}>
        <label className="block space-y-1">
          <span className="text-xs text-muted-foreground">{fromLabel}</span>
          <input
            type="date"
            className="input w-full text-sm"
            value={state.from}
            onChange={(e) => onChange({ ...state, from: e.target.value, emptyOnly: false })}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted-foreground">{toLabel}</span>
          <input
            type="date"
            className="input w-full text-sm"
            value={state.to}
            min={state.from || undefined}
            onChange={(e) => onChange({ ...state, to: e.target.value, emptyOnly: false })}
          />
        </label>
      </div>
      {active ? (
        <button
          type="button"
          className="mt-2 text-xs text-muted-foreground underline hover:text-foreground"
          onClick={onClear}
        >
          {clearLabel}
        </button>
      ) : null}
    </>
  );
}

function VeitDataTableOptionFilter({
  options,
  selected,
  onChange,
  clearLabel,
  onClear,
}: VeitDataTableOptionFilterProps) {
  const toggle = (value: string) => {
    onChange(
      selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value],
    );
  };

  return (
    <>
      <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
        {options.map((opt) => {
          const on = selected.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                on
                  ? 'border-primary bg-primary/10 font-medium text-primary'
                  : 'border-border/70 text-muted-foreground hover:border-border hover:text-foreground'
              }`}
              onClick={() => toggle(opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {selected.length > 0 ? (
        <button
          type="button"
          className="mt-2 text-xs text-muted-foreground underline hover:text-foreground"
          onClick={onClear}
        >
          {clearLabel}
        </button>
      ) : null}
    </>
  );
}

function sortRows<T>(
  rows: T[],
  columns: VeitDataTableColumn<T>[],
  sort: { columnId: string; dir: 'asc' | 'desc' } | null,
): T[] {
  if (!sort) return rows;
  const col = columns.find((c) => c.id === sort.columnId);
  if (!col?.sortable || !col.sortValue) return rows;
  const dir = sort.dir;
  return [...rows].sort((a, b) => compareSort(col.sortValue!(a), col.sortValue!(b), dir));
}

type RowKey = string | number;

export type VeitDataTableProps<T> = {
  columns: VeitDataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => RowKey;
  /** Sprache der Standardtexte (`de`/`en`, z. B. `useI18n().locale`); ohne Angabe Deutsch. */
  locale?: string;
  /** Einzelne Texte überschreiben (Standard: `veitDataTableTexts[locale]`). */
  texts?: Partial<VeitDataTableTexts>;
  /** @deprecated `texts` nehmen (gleiche Felder). */
  labels?: Partial<VeitDataTableLabels>;
  loading?: boolean;
  /** Standard: `texts.loading`. */
  loadingLabel?: ReactNode;
  /** Standard: `texts.empty`; darf ein `VeitEmptyState` sein. */
  emptyLabel?: ReactNode;
  onRowClick?: (row: T) => void;
  /** Optional: `title`-Attribut pro Datenzeile (z. B. Tooltip). */
  getRowTitle?: (row: T) => string | undefined;
  rowClassName?: (row: T) => string | undefined;
  tableClassName?: string;
  /**
   * @deprecated Die Tabelle misst selbst, ob sie passt. Wirkt nur noch mit `narrow="scroll"`, wenn die Tabelle
   * scrollt.
   */
  minWidthClassName?: string;
  /**
   * Was passiert, wenn die Tabelle auch ohne Spalten mit `priority: 3` nicht passt: `cards` (Standard) zeigt eine
   * Kartenliste, `scroll` lässt die Tabelle waagerecht scrollen. Mit `trailingCell` oder `tableFooter` ist der
   * Standard `scroll` (diese Zellen gibt es nur in der Tabelle).
   */
  narrow?: 'cards' | 'scroll';
  /** Zeilen auswählbar (Checkbox je Zeile, Kopf-Checkbox für die sichtbaren Zeilen). */
  selectable?: boolean;
  /** Gesteuerte Auswahl (Schlüssel aus `getRowKey`); ohne Angabe hält die Tabelle die Auswahl selbst. */
  selection?: readonly RowKey[];
  onSelectionChange?: (keys: RowKey[]) => void;
  /** Aktionen für die Auswahl; erscheinen mit der Anzahl über der Tabelle, sobald etwas gewählt ist. */
  bulkActions?: ReactNode | ((rows: T[]) => ReactNode);
  /** Erste Datenspalte bleibt beim waagerechten Scrollen stehen. */
  stickyFirstColumn?: boolean;
  /** Über der Tabelle, links (z. B. Suche, Knöpfe); in der Kartenansicht neben Sortierung und Filter. */
  toolbarSlot?: ReactNode;
  /**
   * client: Filter/Sort über alle `rows` im Speicher (Standard).
   * server: `rows` werden unverändert angezeigt (z. B. API liefert bereits gefilterte/sortierte Seite).
   */
  processing?: 'client' | 'server';
  /**
   * Filter und Sortierung gelten über alle `rows` (client) bzw. nur Anzeige (server);
   * optional Pagination: client = Slice nach Filter/Sort, server = Steuerung über Parent.
   */
  pagination?: VeitDataTablePagination;
  /** Wenn gesetzt: eigenes `<th>` pro Datenspalte (z. B. DnD-Kopf). */
  renderTh?: (column: VeitDataTableColumn<T>, columnIndex: number) => ReactNode;
  /**
   * Umschließt nur die Kopfzellen der Datenspalten (z. B. `@dnd-kit` SortableContext um die `<th>`).
   * Nur sinnvoll zusammen mit `renderTh`.
   */
  wrapHeaderCells?: (headerCells: ReactNode) => ReactNode;
  /** Zusätzliche `<th>`-Knoten nach den Datenspalten. */
  trailingHeader?: ReactNode;
  /** Zusätzliche `<td>`-Knoten pro Zeile nach den Datenzellen. */
  trailingCell?: (row: T) => ReactNode;
  /** Für `colSpan` bei Leer-/Ladezeile, wenn `trailingHeader` zusätzliche Spalten hat. */
  trailingColumnCount?: number;
  /** Optional `<tfoot>` (ein oder mehrere `<tr>`). */
  tableFooter?: ReactNode;
  /** Gesteuerte Spaltenfilter (z. B. Sync mit externem Tag-Filter). */
  columnFilters?: Record<string, string>;
  onColumnFiltersChange?: (filters: Record<string, string>) => void;
  /** Name der Tabelle für Screenreader (`aria-label` an Tabelle bzw. Kartenliste), z. B. „Benutzer“. */
  ariaLabel?: string;
};

const SELECT_PART = '__select';

/** Wert der Sortierauswahl der Kartenansicht für „Standard“ (Radix-Select erlaubt keinen leeren Wert). */
const SORT_DEFAULT = '-';

function alignClass(align: VeitDataTableColumn<unknown>['align']): string {
  return align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';
}

function cellAlignClass(align: VeitDataTableColumn<unknown>['align']): string {
  return align === 'center' ? 'text-center tabular-nums' : align === 'right' ? 'text-right' : '';
}

function isShown(node: ReactNode): boolean {
  return node != null && node !== false && node !== true && node !== '';
}

const stop = (e: MouseEvent) => e.stopPropagation();

function VeitDataTableCheckbox({
  checked,
  indeterminate = false,
  label,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  label: string;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className="flex size-8 shrink-0 cursor-pointer items-center justify-center pointer-coarse:size-11" onClick={stop}>
      <input
        ref={ref}
        type="checkbox"
        className="size-4 cursor-pointer accent-primary"
        checked={checked}
        aria-label={label}
        aria-checked={indeterminate ? 'mixed' : checked}
        onChange={onChange}
      />
    </label>
  );
}

/**
 * Einheitliche Tabelle: Sort/Filter (client), optional Pagination, Auswahl, gemeinsame Kopfzeilen.
 * Misst sich selbst (Passt-Messung über `useVeitFit`): volle Tabelle → ohne Spalten mit `priority: 3` (Wert unter dem
 * Titel) → Kartenliste (`narrow="cards"`, Standard) bzw. waagerechtes Scrollen (`narrow="scroll"`). Im `VeitPanel`
 * ohne eigenen Rahmen. `processing="server"`: keine clientseitige Filter-/Sort-Logik; optional Server-Pagination.
 */
export function VeitDataTable<T>({
  columns,
  rows,
  getRowKey,
  locale,
  texts: textsProp,
  labels,
  loading = false,
  loadingLabel,
  emptyLabel,
  onRowClick,
  getRowTitle,
  rowClassName,
  tableClassName = 'w-full border-collapse text-sm',
  minWidthClassName,
  narrow,
  selectable = false,
  selection: selectionProp,
  onSelectionChange,
  bulkActions,
  stickyFirstColumn = false,
  toolbarSlot,
  processing = 'client',
  pagination,
  renderTh,
  wrapHeaderCells,
  trailingHeader,
  trailingCell,
  trailingColumnCount = 0,
  tableFooter,
  columnFilters: columnFiltersProp,
  onColumnFiltersChange,
  ariaLabel,
}: VeitDataTableProps<T>) {
  const t: VeitDataTableTexts = { ...veitDataTableTextsFor(locale), ...labels, ...textsProp };
  const inFrame = useVeitInFrame();
  const narrowMode = narrow ?? (trailingCell || tableFooter ? 'scroll' : 'cards');
  const tableRef = useRef<HTMLTableElement>(null);
  const [sortSpec, setSortSpec] = useState<{ columnId: string; dir: 'asc' | 'desc' } | null>(null);
  const [uncontrolledColumnFilters, setUncontrolledColumnFilters] = useState<Record<string, string>>({});
  const isFiltersControlled = columnFiltersProp !== undefined;
  const columnFilters = isFiltersControlled ? columnFiltersProp : uncontrolledColumnFilters;
  const [uncontrolledSelection, setUncontrolledSelection] = useState<RowKey[]>([]);
  const selection = selectionProp ?? uncontrolledSelection;
  const selectedSet = useMemo(() => new Set(selection), [selection]);
  const setSelection = useCallback(
    (keys: RowKey[]) => {
      if (selectionProp === undefined) setUncontrolledSelection(keys);
      onSelectionChange?.(keys);
    },
    [onSelectionChange, selectionProp],
  );

  const patchColumnFilters = useCallback(
    (updater: (prev: Record<string, string>) => Record<string, string>) => {
      if (isFiltersControlled) {
        onColumnFiltersChange?.(updater(columnFiltersProp ?? {}));
      } else {
        setUncontrolledColumnFilters(updater);
      }
    },
    [columnFiltersProp, isFiltersControlled, onColumnFiltersChange],
  );
  const [filterOpenFor, setFilterOpenFor] = useState<string | null>(null);
  useVeitPopupHistory(filterOpenFor != null, () => setFilterOpenFor(null));
  const [clientPageIndex, setClientPageIndex] = useState(0);

  const serverPag = isServerPagination(pagination) ? pagination : null;
  const pageSize = pagination && pagination.pageSize > 0 ? pagination.pageSize : 0;
  const paginationLabels = pagination?.labels ?? t.pagination;

  useEffect(() => {
    if (!filterOpenFor) return;
    const onDoc = (e: globalThis.MouseEvent) => {
      if (tableRef.current?.contains(e.target as Node)) return;
      setFilterOpenFor(null);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [filterOpenFor]);

  const handleSortClick = useCallback((columnId: string, sortable: boolean | undefined) => {
    if (!sortable) return;
    setSortSpec((prev) => {
      if (prev?.columnId !== columnId) return { columnId, dir: 'asc' };
      if (prev.dir === 'asc') return { columnId, dir: 'desc' };
      return null;
    });
  }, []);

  const processedRows = useMemo(() => {
    if (processing === 'server') return rows;
    const filtered = applyColumnFilters(rows, columns, columnFilters);
    return sortRows(filtered, columns, sortSpec);
  }, [rows, columns, columnFilters, sortSpec, processing]);

  const effectivePageIndex = serverPag ? serverPag.pageIndex : clientPageIndex;

  const pageCount =
    pageSize > 0 && processing === 'client'
      ? Math.max(1, Math.ceil(processedRows.length / pageSize))
      : serverPag && pageSize > 0
        ? Math.max(1, Math.ceil(Math.max(0, serverPag.totalCount) / pageSize))
        : 1;

  useEffect(() => {
    if (processing === 'server') return;
    setClientPageIndex(0);
  }, [columnFilters, sortSpec, processing]);

  useEffect(() => {
    if (processing === 'server') return;
    setClientPageIndex((p) => Math.min(p, Math.max(0, pageCount - 1)));
  }, [pageCount, processing]);

  const visibleRows = useMemo(() => {
    if (processing === 'server') return processedRows;
    if (pageSize <= 0) return processedRows;
    const start = clientPageIndex * pageSize;
    return processedRows.slice(start, start + pageSize);
  }, [processedRows, clientPageIndex, pageSize, processing]);

  // --- Passt-Messung -------------------------------------------------------------------------------------------
  const roles = useMemo(() => resolveVeitDataTableRoles(columns), [columns]);
  const [canMeasure, setCanMeasure] = useState(false);
  useEffect(() => setCanMeasure(typeof ResizeObserver !== 'undefined'), []);
  const previousLevel = useRef<VeitDataTableLevel | undefined>(undefined);
  const parts = useMemo(() => [SELECT_PART, ...columns.map((c) => c.id)], [columns]);
  const { level, rootRef, measure } = useVeitFit<string, VeitDataTableLevel>({
    parts,
    initial: 'narrow',
    resolve: ({ available, parts: widths }) =>
      resolveVeitDataTableLevel(
        {
          available,
          extra: selectable ? (widths[SELECT_PART] ?? 0) : 0,
          columns: columns.map((c) => ({
            width: widths[c.id] ?? 0,
            priority: c.priority ?? 1,
            title: roles.get(c.id) === 'title',
          })),
        },
        previousLevel.current,
      ),
    deps: [columns, selectable],
  });
  useEffect(() => {
    previousLevel.current = level;
  }, [level]);
  const showCards = level === 'narrow' && narrowMode === 'cards';
  const tableColumns = level === 'full' ? columns : columns.filter((c) => (c.priority ?? 1) !== 3);
  const movedColumns = level === 'full' ? [] : columns.filter((c) => (c.priority ?? 1) === 3);
  const titleColumnId =
    tableColumns.find((c) => roles.get(c.id) === 'title')?.id ?? tableColumns[0]?.id ?? null;
  const measureRows = visibleRows.slice(0, VEIT_DATA_TABLE_MEASURE_ROWS);

  // --- Auswahl ------------------------------------------------------------------------------------------------
  const visibleKeys = useMemo(() => visibleRows.map(getRowKey), [visibleRows, getRowKey]);
  const selectAllState = veitDataTableSelectionState(selectedSet, visibleKeys);
  const toggleRow = (key: RowKey) =>
    setSelection(selectedSet.has(key) ? selection.filter((k) => k !== key) : [...selection, key]);
  const toggleAll = () => setSelection(toggleVeitDataTableSelectAll(selection, visibleKeys));
  const selectedRows = useMemo(
    () => (selectable && selection.length > 0 ? rows.filter((row) => selectedSet.has(getRowKey(row))) : []),
    [getRowKey, rows, selectable, selectedSet, selection.length],
  );

  const colSpan = tableColumns.length + trailingColumnCount + (selectable ? 1 : 0);

  const totalForFooter =
    processing === 'server' && serverPag ? Math.max(0, serverPag.totalCount) : processedRows.length;

  const showPagination =
    pageSize > 0 &&
    pagination != null &&
    (processing === 'server' ? totalForFooter > 0 : processedRows.length > 0);

  const fromIdx = showPagination ? effectivePageIndex * pageSize + 1 : processedRows.length > 0 ? 1 : 0;
  const toIdx = showPagination
    ? Math.min((effectivePageIndex + 1) * pageSize, totalForFooter)
    : processedRows.length;

  const canPrev = showPagination && effectivePageIndex > 0;
  const canNext =
    showPagination &&
    (processing === 'server' && serverPag
      ? (effectivePageIndex + 1) * pageSize < totalForFooter
      : effectivePageIndex < pageCount - 1);

  const goPrev = () => {
    if (!pagination || pageSize <= 0) return;
    if (serverPag) {
      serverPag.onPageChange(Math.max(0, effectivePageIndex - 1));
    } else {
      setClientPageIndex((p) => Math.max(0, p - 1));
    }
  };

  const goNext = () => {
    if (!pagination || pageSize <= 0) return;
    if (serverPag) {
      const maxIdx = Math.max(0, Math.ceil(totalForFooter / pageSize) - 1);
      serverPag.onPageChange(Math.min(maxIdx, effectivePageIndex + 1));
    } else {
      setClientPageIndex((p) => Math.min(pageCount - 1, p + 1));
    }
  };

  const clearColumnFilter = (columnId: string) =>
    patchColumnFilters((prev) => {
      const next = { ...prev };
      delete next[columnId];
      return next;
    });

  /** Filter einer Spalte (Popover im Kopf, Filterbereich der Kartenansicht). */
  const renderFilterControl = (col: VeitDataTableColumn<T>, onDone: () => void, autoFocus: boolean) => {
    const onClear = () => {
      clearColumnFilter(col.id);
      onDone();
    };
    if (col.filterType === 'dateRange') {
      return (
        <VeitDataTableDateRangeFilter
          state={parseDateRangeFilter(columnFilters[col.id] ?? '')}
          allowEmpty={!!col.filterAllowEmpty}
          emptyLabel={col.filterEmptyLabel ?? t.filterEmptyOnly}
          fromLabel={t.filterDateFrom}
          toLabel={t.filterDateTo}
          clearLabel={t.clearFilter}
          onChange={(state) => patchColumnFilters((prev) => ({ ...prev, [col.id]: serializeDateRangeFilter(state) }))}
          onClear={onClear}
        />
      );
    }
    if (col.filterType === 'numberRange') {
      return (
        <VeitDataTableNumberRangeFilter
          state={parseNumberRangeFilter(columnFilters[col.id] ?? '')}
          allowEmpty={!!col.filterAllowEmpty}
          emptyLabel={col.filterEmptyLabel ?? t.filterEmptyOnly}
          fromLabel={t.filterNumberFrom}
          toLabel={t.filterNumberTo}
          clearLabel={t.clearFilter}
          step={col.filterNumberStep ?? (col.filterNumberDivisor === 100 ? '0.01' : 'any')}
          onChange={(state) => patchColumnFilters((prev) => ({ ...prev, [col.id]: serializeNumberRangeFilter(state) }))}
          onClear={onClear}
        />
      );
    }
    if ((col.filterType === 'enum' || col.filterType === 'tags') && col.filterOptions && col.filterOptions.length > 0) {
      return (
        <VeitDataTableOptionFilter
          options={col.filterOptions}
          selected={parseMultiFilter(columnFilters[col.id] ?? '')}
          onChange={(selected) => patchColumnFilters((prev) => ({ ...prev, [col.id]: serializeMultiFilter(selected) }))}
          clearLabel={t.clearFilter}
          onClear={onClear}
        />
      );
    }
    return (
      <>
        <input
          type="search"
          className="input w-full text-sm"
          placeholder={t.filterPlaceholder}
          aria-label={typeof col.header === 'string' ? col.header : t.filterColumn}
          value={columnFilters[col.id] ?? ''}
          onChange={(e) => patchColumnFilters((prev) => ({ ...prev, [col.id]: e.target.value }))}
          autoFocus={autoFocus}
        />
        {(columnFilters[col.id] ?? '') !== '' || autoFocus ? (
          <button
            type="button"
            className="mt-2 text-xs text-muted-foreground underline hover:text-foreground"
            onClick={onClear}
          >
            {t.clearFilter}
          </button>
        ) : null}
      </>
    );
  };

  const rowInteraction = (row: T) =>
    onRowClick
      ? {
          tabIndex: 0,
          onClick: () => onRowClick(row),
          onKeyDown: (e: KeyboardEvent) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onRowClick(row);
            }
          },
        }
      : {};

  const headerLabel = (col: VeitDataTableColumn<T>, align: string) => (
    <div className={`min-h-11 min-w-0 px-0.5 py-1 ${align}`}>
      <span className="line-clamp-2 break-words font-medium leading-tight text-foreground">{col.header}</span>
    </div>
  );

  // --- Tabelle --------------------------------------------------------------------------------------------------
  const stickyClass = (col: VeitDataTableColumn<T>, header: boolean) =>
    stickyFirstColumn && col.id === tableColumns[0]?.id ? `sticky left-0 z-10 ${header ? 'bg-muted' : 'bg-card'}` : '';

  const renderTable = () => (
    <table
      ref={tableRef}
      aria-label={ariaLabel}
      className={`${tableClassName} ${level === 'narrow' && minWidthClassName ? minWidthClassName : ''}`.trim()}
    >
      <thead>
        <tr className="border-b border-border bg-muted/30">
          {selectable ? (
            <th className="w-px px-1 py-2 align-bottom">
              <VeitDataTableCheckbox
                checked={selectAllState === 'all'}
                indeterminate={selectAllState === 'some'}
                label={t.selectAll}
                onChange={toggleAll}
              />
            </th>
          ) : null}
          {renderTh
            ? wrapHeaderCells
              ? wrapHeaderCells(
                  <>
                    {tableColumns.map((col, columnIndex) => (
                      <Fragment key={col.id}>{renderTh(col, columnIndex)}</Fragment>
                    ))}
                  </>,
                )
              : tableColumns.map((col, columnIndex) => <Fragment key={col.id}>{renderTh(col, columnIndex)}</Fragment>)
            : tableColumns.map((col) => {
                const sortOn = sortSpec?.columnId === col.id;
                const sortDir: 'asc' | 'desc' | undefined = sortOn ? sortSpec?.dir : undefined;
                const filterOn = columnFilterActive(col.filterable, col.filterType, columnFilters[col.id] ?? '');
                const align = alignClass(col.align);
                return (
                  <th
                    key={col.id}
                    className={`relative px-1 py-2 align-bottom ${align} ${stickyClass(col, true)} ${col.thClassName ?? ''}`}
                    aria-sort={sortOn ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    <VeitDataTableHeaderCell
                      label={headerLabel(col, align)}
                      sortOn={sortOn}
                      filterOn={filterOn}
                      sortDir={sortDir}
                      onSortClick={(e) => {
                        e.stopPropagation();
                        handleSortClick(col.id, col.sortable);
                      }}
                      onFilterClick={(e) => {
                        e.stopPropagation();
                        if (!col.filterable) return;
                        setFilterOpenFor((prev) => (prev === col.id ? null : col.id));
                      }}
                      sortLabel={t.sortColumn}
                      filterLabel={t.filterColumn}
                      showSort={!!col.sortable}
                      showFilter={!!col.filterable}
                    />
                    {filterOpenFor === col.id && col.filterable ? (
                      <div
                        className="absolute top-full left-0 z-40 mt-1 max-w-80 min-w-48 rounded-md border border-border bg-background p-2 shadow-md"
                        role="dialog"
                        aria-label={t.filterColumn}
                      >
                        {renderFilterControl(col, () => setFilterOpenFor(null), true)}
                      </div>
                    ) : null}
                  </th>
                );
              })}
          {trailingHeader}
        </tr>
      </thead>
      <tbody>
        {loading && rows.length === 0 ? (
          <tr>
            <td colSpan={colSpan} className="p-6 text-muted-foreground">
              {loadingLabel ?? t.loading}
            </td>
          </tr>
        ) : processedRows.length === 0 ? (
          <tr>
            <td colSpan={colSpan} className="p-6 text-muted-foreground">
              {emptyLabel ?? t.empty}
            </td>
          </tr>
        ) : (
          visibleRows.map((row) => {
            const key = getRowKey(row);
            const selected = selectable && selectedSet.has(key);
            return (
              <tr
                key={key}
                title={getRowTitle?.(row)}
                aria-selected={selectable ? selected : undefined}
                className={`border-b border-border/80 align-top last:border-b-0 ${selected ? 'bg-primary/5' : ''} ${
                  onRowClick
                    ? 'cursor-pointer touch-manipulation hover:bg-muted/20 focus-visible:outline-2 focus-visible:outline-ring active:bg-muted/40'
                    : ''
                } ${rowClassName?.(row) ?? ''}`}
                {...rowInteraction(row)}
              >
                {selectable ? (
                  <td className="w-px px-1 py-1 align-middle">
                    <VeitDataTableCheckbox checked={selected} label={t.selectRow} onChange={() => toggleRow(key)} />
                  </td>
                ) : null}
                {tableColumns.map((col) => (
                  <td
                    key={col.id}
                    className={`px-2 py-2 align-middle ${cellAlignClass(col.align)} ${stickyClass(col, false)} ${col.tdClassName ?? ''}`}
                    onClick={roles.get(col.id) === 'actions' ? stop : undefined}
                  >
                    {col.cell(row)}
                    {col.id === titleColumnId
                      ? movedColumns.map((moved) => {
                          const value = moved.cell(row);
                          return isShown(value) ? (
                            <div key={moved.id} className="mt-0.5 min-w-0 text-xs text-muted-foreground">
                              {value}
                            </div>
                          ) : null;
                        })
                      : null}
                  </td>
                ))}
                {trailingCell ? trailingCell(row) : null}
              </tr>
            );
          })
        )}
      </tbody>
      {tableFooter}
    </table>
  );

  // --- Karten ---------------------------------------------------------------------------------------------------
  const byRole = (role: VeitDataTableRole) => columns.filter((c) => roles.get(c.id) === role);
  const cardColumns = {
    title: byRole('title'),
    subtitle: byRole('subtitle'),
    meta: byRole('meta'),
    badge: byRole('badge'),
    amount: byRole('amount'),
    actions: byRole('actions'),
  };

  const renderCard = (row: T) => {
    const key = getRowKey(row);
    const selected = selectable && selectedSet.has(key);
    const meta: VeitMetaPart[] = [];
    for (const col of cardColumns.meta) {
      const value = col.cell(row);
      if (!isShown(value)) continue;
      meta.push(
        typeof col.header === 'string' && col.header.trim() !== '' ? (
          <>
            {col.header}: {value}
          </>
        ) : (
          value
        ),
      );
    }
    const badges = cardColumns.badge.map((col) => <Fragment key={col.id}>{col.cell(row)}</Fragment>);
    const actions = cardColumns.actions.map((col) => <Fragment key={col.id}>{col.cell(row)}</Fragment>);
    const amounts = cardColumns.amount.map((col) => col.cell(row)).filter(isShown);
    return (
      <li
        key={key}
        title={getRowTitle?.(row)}
        aria-selected={selectable ? selected : undefined}
        className={`flex items-start gap-2 ${inFrame ? 'py-3' : 'rounded-lg border border-border p-3'} ${
          selected ? 'bg-primary/5' : ''
        } ${
          onRowClick
            ? 'cursor-pointer touch-manipulation hover:bg-muted/20 focus-visible:outline-2 focus-visible:outline-ring active:bg-muted/40'
            : ''
        } ${rowClassName?.(row) ?? ''}`}
        {...rowInteraction(row)}
      >
        {selectable ? (
          <div className="-my-1 -ml-1">
            <VeitDataTableCheckbox checked={selected} label={t.selectRow} onChange={() => toggleRow(key)} />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 text-sm font-medium text-foreground">
              {cardColumns.title.map((col) => (
                <Fragment key={col.id}>{col.cell(row)}</Fragment>
              ))}
            </div>
            {amounts.length > 0 ? (
              <div className="shrink-0 text-right text-sm font-medium tabular-nums text-foreground">
                {amounts.map((value, i) => (
                  <div key={i}>{value}</div>
                ))}
              </div>
            ) : null}
          </div>
          {cardColumns.subtitle.map((col) => {
            const value = col.cell(row);
            return isShown(value) ? (
              <div key={col.id} className="mt-0.5 min-w-0 text-sm text-muted-foreground">
                {value}
              </div>
            ) : null;
          })}
          {meta.length > 0 ? (
            <div className="mt-1 text-xs text-muted-foreground">
              <VeitMetaParts parts={meta} />
            </div>
          ) : null}
          {badges.length > 0 || actions.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{badges}</div>
              {actions.length > 0 ? (
                <div className="ml-auto flex items-center gap-1" onClick={stop}>
                  {actions}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </li>
    );
  };

  const renderCards = () =>
    loading && rows.length === 0 ? (
      <div className="px-1 py-6 text-sm text-muted-foreground">{loadingLabel ?? t.loading}</div>
    ) : processedRows.length === 0 ? (
      <div className="px-1 py-6 text-sm text-muted-foreground">{emptyLabel ?? t.empty}</div>
    ) : (
      <ul aria-label={ariaLabel} className={`m-0 list-none p-0 ${inFrame ? 'divide-y divide-border' : 'flex flex-col gap-2'}`}>
        {visibleRows.map(renderCard)}
      </ul>
    );

  // --- Leisten über der Tabelle ------------------------------------------------------------------------------------
  const sortableColumns = columns.filter((c) => c.sortable && c.sortValue);
  const filterableColumns = columns.filter((c) => c.filterable);
  const activeFilterCount = filterableColumns.filter((c) =>
    columnFilterActive(c.filterable, c.filterType, columnFilters[c.id] ?? ''),
  ).length;
  const columnName = (col: VeitDataTableColumn<T>) => (typeof col.header === 'string' ? col.header : col.id);

  // Kartenansicht: Sortierung und Spaltenfilter über `VeitFilterBar` (Sortierauswahl, „Filter (n)“ mit Sheet, aktive
  // Filter als entfernbare Chips). `toolbarSlot` steht dort am Ende der Leiste.
  const sortItems = [
    { value: SORT_DEFAULT, label: t.sortNone },
    ...sortableColumns.flatMap((col) => [
      { value: `${col.id}:asc`, label: `${columnName(col)} · ${t.sortAscending}` },
      { value: `${col.id}:desc`, label: `${columnName(col)} · ${t.sortDescending}` },
    ]),
  ];
  const activeColumnFilters = filterableColumns
    .filter((c) => columnFilterActive(c.filterable, c.filterType, columnFilters[c.id] ?? ''))
    .map((col) => ({ id: col.id, label: columnName(col), onRemove: () => clearColumnFilter(col.id) }));
  const cardBar =
    showCards && (sortableColumns.length > 0 || filterableColumns.length > 0) ? (
      <VeitFilterBarInternal
        filtersInSheet
        locale={locale}
        texts={{ sort: t.sortBy, filters: t.filters, filtersWithCount: `${t.filters} ({count})` }}
        sort={
          sortableColumns.length > 0
            ? {
                value: sortSpec ? `${sortSpec.columnId}:${sortSpec.dir}` : SORT_DEFAULT,
                onChange: (value) => {
                  const [columnId, dir] = value.split(':');
                  setSortSpec(columnId && (dir === 'asc' || dir === 'desc') ? { columnId, dir } : null);
                },
                items: sortItems,
              }
            : undefined
        }
        filters={
          filterableColumns.length > 0 ? (
            <>
              {filterableColumns.map((col) => (
                <div key={col.id}>
                  <p className="mb-1 text-xs font-medium text-foreground">{col.header}</p>
                  {renderFilterControl(col, () => undefined, false)}
                </div>
              ))}
            </>
          ) : undefined
        }
        activeFilterCount={activeFilterCount}
        activeFilters={activeColumnFilters}
        onReset={activeFilterCount > 0 ? () => patchColumnFilters(() => ({})) : undefined}
        trailing={toolbarSlot}
      />
    ) : null;

  const bulkBar =
    selectable && selection.length > 0 ? (
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm">
        <span className="font-medium text-foreground" aria-live="polite">
          {t.selectedCount.replace('{count}', String(selection.length))}
        </span>
        {bulkActions ? (
          <div className="flex flex-wrap items-center gap-2">
            {typeof bulkActions === 'function' ? bulkActions(selectedRows) : bulkActions}
          </div>
        ) : null}
        <button
          type="button"
          className="ml-auto text-xs text-muted-foreground underline hover:text-foreground"
          onClick={() => setSelection([])}
        >
          {t.clearSelection}
        </button>
      </div>
    ) : null;

  const tableFrame = showCards ? '' : `overflow-x-auto ${inFrame ? '' : 'rounded-lg border border-border'}`;

  return (
    <div className="space-y-3">
      {cardBar ?? (toolbarSlot ? <div className="flex flex-wrap items-center gap-2">{toolbarSlot}</div> : null)}
      {bulkBar}
      <div ref={rootRef as RefObject<HTMLDivElement>} className={tableFrame}>
        {canMeasure ? (
          <VeitMeasureHost>
            <table className="w-max border-collapse text-sm">
              <thead>
                <tr>
                  {selectable ? (
                    <th ref={measure(SELECT_PART)} className="w-px px-1 py-2">
                      <span className="block size-8 pointer-coarse:size-11" />
                    </th>
                  ) : null}
                  {columns.map((col) => (
                    <th key={col.id} ref={measure(col.id)} className="px-1 py-2">
                      <VeitDataTableHeaderCell
                        label={headerLabel(col, alignClass(col.align))}
                        sortOn={false}
                        filterOn={false}
                        onSortClick={() => undefined}
                        onFilterClick={() => undefined}
                        sortLabel={t.sortColumn}
                        filterLabel={t.filterColumn}
                        showSort={!!col.sortable}
                        showFilter={!!col.filterable}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {measureRows.map((row) => (
                  <tr key={getRowKey(row)}>
                    {selectable ? <td /> : null}
                    {columns.map((col) => (
                      <td key={col.id} className={`px-2 py-2 ${col.tdClassName ?? ''}`}>
                        <div className="max-w-96">{col.cell(row)}</div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </VeitMeasureHost>
        ) : null}
        {showCards ? renderCards() : renderTable()}
      </div>

      {showPagination && pagination ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p>
            {paginationLabels.summary
              .replace('{from}', String(fromIdx))
              .replace('{to}', String(toIdx))
              .replace('{total}', String(totalForFooter))}
          </p>
          <div className="flex items-center gap-2">
            <span>
              {paginationLabels.pageOf
                .replace('{page}', String(effectivePageIndex + 1))
                .replace('{pages}', String(pageCount))}
            </span>
            <button type="button" className="btn-secondary text-xs" disabled={!canPrev || loading} onClick={goPrev}>
              {paginationLabels.prev}
            </button>
            <button type="button" className="btn-secondary text-xs" disabled={!canNext || loading} onClick={goNext}>
              {paginationLabels.next}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
