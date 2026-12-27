import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, Search } from 'lucide-react';
import { foldLanguageSearchText, uiLanguageAutonym, uiLanguageDisplayName } from '@veit/intl';
import { PopupShell } from './PopupShell.js';
import { usePopupContext } from './popupContext.js';
import { useVeitPopupTexts } from './popupTexts.js';
import { useDebouncedValue } from './useDebouncedValue.js';
import type { VeitPopupAnchor } from './usePopupAnchor.js';
import { useVeitPopupAsSheet } from './useVeitPopupAsSheet.js';

/** Ab so vielen festen Einträgen gibt es ein Suchfeld. */
const SEARCH_FROM = 8;
const SEARCH_DELAY_MS = 280;

export type VeitPickerItem<T> = {
  value: T;
  /** Nur nötig, wenn `value` keine Zahl und kein Text ist. */
  key?: string | number;
  label: string;
  /** Zweite Zeile, z. B. was die Wahl bewirkt. */
  description?: ReactNode;
  /** Symbol oder Vorschaubild. */
  icon?: ReactNode;
  /** Farbfeld statt Symbol. */
  color?: string;
};

export type VeitPickerProps<T> = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Feste Liste oder eine Suche, die Treffer lädt (muss stabil sein, `useCallback`). */
  items: readonly VeitPickerItem<T>[] | ((query: string) => Promise<readonly VeitPickerItem<T>[]>);
  value?: T | null;
  busy?: boolean;
  /** Bleibt über der Liste stehen, z. B. eine Gruppe zum Eingrenzen. */
  filters?: ReactNode;
  /** Kacheln mit Bild oben statt Zeilen. */
  grid?: boolean;
  /** Als Menü neben der Klickstelle oder dem Element; auf schmalen Fenstern ein Sheet. */
  anchor?: VeitPopupAnchor | null;
} & (
  | { none?: undefined; onSelect: (value: T) => void }
  | {
      /** Beschriftung für „nichts davon“; wählt `null`. */
      none: string;
      onSelect: (value: T | null) => void;
    }
);

/** Eins aus einer Liste wählen; die Wahl schließt. Lange und geladene Listen haben ein Suchfeld. */
export function VeitPicker<T>(props: VeitPickerProps<T>) {
  const { open, onClose, title, description, busy = false, anchor = null } = props;
  const asSheet = useVeitPopupAsSheet(open && anchor != null);
  return (
    <PopupShell open={open} onClose={onClose} title={title} description={description} busy={busy} anchor={asSheet ? null : anchor}>
      <PickerBody {...props} />
    </PopupShell>
  );
}

function PickerBody<T>({ items, value, busy = false, filters, grid = false, none, onSelect }: VeitPickerProps<T>) {
  const texts = useVeitPopupTexts();
  const { finish } = usePopupContext();
  const [query, setQuery] = useState('');
  const loads = typeof items === 'function';
  const found = useLoadedItems(loads ? items : null, query.trim());
  const searchable = loads || items.length > SEARCH_FROM;
  const rows = useMemo(() => {
    if (loads) return found.items;
    const needle = foldLanguageSearchText(query.trim());
    if (needle === '') return items;
    return items.filter(({ label, description }) =>
      foldLanguageSearchText(typeof description === 'string' ? `${label} ${description}` : label).includes(needle),
    );
  }, [loads, items, found.items, query]);

  const pick = (next: T | null) => {
    (onSelect as (value: T | null) => void)(next);
    finish();
  };
  const row = (key: string, selected: boolean, content: ReactNode, next: T | null) => (
    <li key={key} role="option" aria-selected={selected} className="min-w-0">
      <button
        type="button"
        disabled={busy}
        onClick={() => pick(next)}
        className={`flex min-h-11 w-full gap-3 rounded-xl border px-3 py-2 text-sm transition hover:bg-muted/50 ${
          grid ? 'h-full flex-col items-center text-center' : 'items-center text-left'
        } ${selected ? 'border-primary/40 bg-primary/5' : 'border-transparent'}`}
      >
        {content}
        {selected && !grid ? <Check className="size-4 shrink-0 text-primary" aria-hidden /> : null}
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-3">
      {searchable ? (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            className="input min-h-11 w-full pl-9 text-base sm:text-sm"
            autoFocus={loads}
            aria-label={texts.search}
            placeholder={texts.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
      ) : null}
      {filters}
      {found.error != null ? (
        <p className="text-sm text-destructive">{found.error}</p>
      ) : found.loading && rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{texts.loading}</p>
      ) : rows.length === 0 && none == null ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{texts.noResults}</p>
      ) : (
        <ul className={grid ? 'grid grid-cols-3 gap-2 sm:grid-cols-4' : 'flex flex-col gap-1'} role="listbox" aria-busy={found.loading}>
          {none != null && query === '' ? row('none', value == null, <span className="min-w-0 flex-1 font-medium">{none}</span>, null) : null}
          {rows.map((item) =>
            row(
              String(item.key ?? item.value),
              value != null && item.value === value,
              <>
                {item.color != null ? (
                  <span className="size-9 shrink-0 rounded-lg border border-border shadow-sm" style={{ backgroundColor: item.color }} aria-hidden />
                ) : item.icon != null ? (
                  <span className="flex min-h-9 min-w-9 shrink-0 items-center justify-center text-muted-foreground" aria-hidden>
                    {item.icon}
                  </span>
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={grid ? 'line-clamp-2 font-medium' : 'truncate font-medium'}>{item.label}</span>
                  {item.description != null ? <span className="text-xs text-muted-foreground">{item.description}</span> : null}
                </span>
              </>,
              item.value,
            ),
          )}
        </ul>
      )}
    </div>
  );
}

function useLoadedItems<T>(load: ((query: string) => Promise<readonly VeitPickerItem<T>[]>) | null, query: string) {
  // Die erste Liste kommt sofort, erst Tippen wartet.
  const delayed = useDebouncedValue(query, SEARCH_DELAY_MS);
  const [result, setResult] = useState<{ items: readonly VeitPickerItem<T>[]; loading: boolean; error: string | null }>({
    items: [],
    loading: load != null,
    error: null,
  });
  useEffect(() => {
    if (!load) return;
    let current = true;
    setResult((previous) => ({ ...previous, loading: true, error: null }));
    load(delayed).then(
      (items) => {
        if (current) setResult({ items, loading: false, error: null });
      },
      (error: unknown) => {
        if (current) setResult({ items: [], loading: false, error: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [load, delayed]);
  return result;
}

/** Sprachen für `VeitPicker`: Eigenname, darunter der Name in der aktuellen Sprache. */
export function veitLanguagePickerItems(locales: readonly string[], currentLocale: string): VeitPickerItem<string>[] {
  return locales.map((value) => {
    const label = uiLanguageAutonym(value);
    const translated = uiLanguageDisplayName(value, currentLocale).trim();
    const same = translated.toLowerCase() === label.trim().toLowerCase();
    return { value, label, description: translated !== '' && !same ? translated : undefined };
  });
}
