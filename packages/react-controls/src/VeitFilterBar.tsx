import { CalendarCheck, ChevronLeft, ChevronRight, ListFilter, X } from 'lucide-react';
import { useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useVeitSwipe } from '@veit/react-dnd';
import { useVeitDialogDismiss, VeitEntityDialog } from '@veit/react-dialog';

import { useVeitFit } from './useVeitFit.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { VeitSearchInput } from './VeitSearchInput.js';
import { VeitSelect, type VeitSelectOption } from './VeitSelect.js';
import { VeitTabBar } from './VeitTabBar.js';
import {
  resolveVeitFilterBarLevel,
  VEIT_FILTER_BAR_PARTS,
  veitFilterBarButtonLabel,
  veitFilterBarHasSheet,
  veitFilterBarTextsFor,
  type VeitFilterBarLevel,
  type VeitFilterBarTexts,
} from './veitFilterBarLayout.js';
import { VeitFilterBarChipsProvider } from './veitFilterBarChips.js';
import { veitFilterBarChipsInRow, veitFilterBarCountPlacement } from './veitCompact.js';
import { useVeitPageAsideBeside } from './veitPageAside.js';

export type VeitFilterBarSearch = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Standard: `placeholder`, sonst `texts.search`. */
  ariaLabel?: string;
};

export type VeitFilterBarSort = {
  value: string;
  onChange: (value: string) => void;
  items: readonly VeitSelectOption[];
  /** Standard: `texts.sort`. */
  ariaLabel?: string;
  /**
   * `select` (Standard): Auswahlliste. `segmented`: für wenige Optionen (2–4) eine segmentierte Gruppe neben der
   * Suche, solange die ganze Leiste in eine Zeile passt (`inline`); in den schmaleren Stufen die Auswahlliste.
   */
  variant?: 'select' | 'segmented';
};

/** Zeitraum-Navigation „‹ Heute ›“ mit Beschriftung (Kalender, Rechnungen, Pegel). */
export type VeitFilterBarPeriod = {
  /** Aktueller Zeitraum, z. B. „Dezember 2026“ oder „8.–14. Dez.“. */
  label: ReactNode;
  /** Kurzform für die schmale Leiste (`compact`), z. B. „Dez. 2026“; Standard: `label`. */
  shortLabel?: ReactNode;
  onPrev: () => void;
  onNext: () => void;
  /** Knopf „Heute“ (fehlt ohne Rückruf). */
  onToday?: () => void;
  /** Die Beschriftung wird zum Knopf, der z. B. einen Datumswähler öffnet. */
  onPick?: () => void;
  /** Standard: `true`. Ohne Vorgänger/Nachfolger ist der Pfeil gesperrt und Wischen federt nur. */
  canPrev?: boolean;
  canNext?: boolean;
  /** Der Zeitraum enthält heute: „Heute“ ist gesperrt. */
  isCurrent?: boolean;
};

export type VeitFilterBarActiveFilter = {
  id: string;
  /** Kurz, z. B. „Status: offen“; auch im aria-label des Entfernen-Knopfs. */
  label: string;
  onRemove: () => void;
};

export type VeitFilterBarProps = {
  search?: VeitFilterBarSearch;
  /** Häufigster Filter als Chips (höchstens etwa 6, z. B. `VeitFieldTagFilterBar`); schmal eine wischbare Zeile. */
  chips?: ReactNode;
  /** Weitere Filter (z. B. `VeitSelect`s); breit in der Zeile, sonst im Sheet „Filter (n)“. */
  filters?: ReactNode;
  /** Zahl aktiver Filter für „Filter (n)“. */
  activeFilterCount?: number;
  /** Aktive Filter als entfernbare Chips unter der Leiste (sobald die Filter im Sheet stehen). */
  activeFilters?: readonly VeitFilterBarActiveFilter[];
  /** Alle Filter zurücksetzen: Knopf neben den aktiven Filtern und im Sheet. */
  onReset?: () => void;
  sort?: VeitFilterBarSort;
  period?: VeitFilterBarPeriod;
  /** Trefferzahl, z. B. „128 Lampen“ (wird vorgelesen, wenn sie sich ändert). */
  count?: ReactNode;
  /** Aktion am Ende der Zeile, z. B. „Spalte hinzufügen“. */
  trailing?: ReactNode;
  /** Klebt oben am Scroll-Container. */
  sticky?: boolean;
  /** `aside`: in der Begleitspalte einer `VeitPage` (neben dem Inhalt) als Filterspalte, sonst wie `bar`. */
  layout?: 'bar' | 'aside';
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitFilterBarTexts>;
  className?: string;
};

const READ_SEARCH = { search: (el: HTMLElement) => el.offsetWidth };

/** Alle Steuerelemente der Leiste sind 44 px hoch (wie `VeitSelect` und das Suchfeld). */
const ICON_BUTTON = 'btn-secondary btn-icon focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Filterleiste (Komponentenplan Nr. 12): Suche, Chips, Filter, Sortierung, Zeitraum, Trefferzahl. Passt-Messung am
 * eigenen Container: alles in einer Zeile, wenn es passt; sonst Suche + Sortierung + „Filter (n)“ oben, Chips als
 * wischbare Zeile darunter, Filter im Sheet, aktive Filter als entfernbare Chips. Stufen und Abstände sind fest.
 */
export function VeitFilterBar(props: VeitFilterBarProps) {
  const beside = useVeitPageAsideBeside();
  if (props.layout === 'aside' && beside) return <AsideColumn {...props} />;
  return <Bar {...props} />;
}

/**
 * Für Bausteine im Paket (`VeitDataTable`): `filtersInSheet` = die Filter sind keine einzeiligen Selects und stehen
 * immer im Sheet. Nicht exportiert (Grundregel 6).
 */
export function VeitFilterBarInternal(props: VeitFilterBarProps & { filtersInSheet?: boolean }) {
  return <Bar {...props} />;
}

function useTexts(locale: string | undefined, texts: Partial<VeitFilterBarTexts> | undefined): VeitFilterBarTexts {
  return { ...veitFilterBarTextsFor(locale), ...texts };
}

function Bar({
  search,
  chips,
  filters,
  activeFilterCount,
  activeFilters,
  onReset,
  sort,
  period,
  count,
  trailing,
  sticky = false,
  ariaLabel,
  locale,
  texts,
  className = '',
  filtersInSheet = false,
}: VeitFilterBarProps & { filtersInSheet?: boolean }) {
  const t = useTexts(locale, texts);
  const [sheetOpen, setSheetOpen] = useState(false);
  const has = { filters: shown(filters), sort: sort != null && sort.items.length > 0 };
  const hasActive = (activeFilters?.length ?? 0) > 0;
  const canReset = onReset != null && ((activeFilterCount ?? 0) > 0 || hasActive);
  const {
    level: { level, chipsInRow },
    rootRef,
    measure,
  } = useVeitFit<(typeof VEIT_FILTER_BAR_PARTS)[number], { level: VeitFilterBarLevel; chipsInRow: boolean }>({
    parts: VEIT_FILTER_BAR_PARTS,
    resolve: (m) => {
      const resolved = resolveVeitFilterBarLevel(m, { filtersInSheet });
      return { level: resolved, chipsInRow: veitFilterBarChipsInRow(m, resolved) };
    },
    // Die Suche zählt mit ihrer Mindestbreite: leere Messkopie mit `w-48`.
    read: READ_SEARCH,
    initial: { level: has.filters ? 'minimal' : 'stacked', chipsInRow: false },
  });
  const inline = level === 'inline';
  const narrow = level === 'stacked' || level === 'minimal';
  const sortInSheet = level === 'minimal';
  const hasSheet = veitFilterBarHasSheet(level, has);
  const buttonLabel = veitFilterBarButtonLabel(t, activeFilterCount);

  // Segmentierte Sortierung nur, wenn alles in einer Zeile steht; sonst die Auswahlliste, damit die Suche ihre
  // Breite behält (auf dem Handy wäre das Suchfeld neben einer Segmentgruppe zu schmal).
  const sortControl = (id?: string, forMeasure = false) =>
    has.sort && sort!.variant === 'segmented' && !id && (inline || forMeasure) ? (
      <SortSegments sort={sort!} label={sort!.ariaLabel ?? t.sort} />
    ) : has.sort ? (
      <div className={id ? 'w-full' : 'w-max max-w-full shrink-0'}>
        <VeitSelect
          id={id}
          value={sort!.value}
          onValueChange={sort!.onChange}
          options={sort!.items}
          aria-label={sort!.ariaLabel ?? t.sort}
        />
      </div>
    ) : null;
  const filterButton = (onClick?: () => void) => (
    <button
      type="button"
      className={`btn-secondary min-h-11 shrink-0 whitespace-nowrap ${(activeFilterCount ?? 0) > 0 ? 'text-primary' : ''}`.trim()}
      aria-haspopup="dialog"
      aria-expanded={onClick ? sheetOpen : undefined}
      onClick={onClick}
    >
      <ListFilter className="size-4" aria-hidden />
      {buttonLabel}
    </button>
  );
  const resetButton = canReset ? (
    <button type="button" className="btn-ghost shrink-0 whitespace-nowrap text-xs pointer-coarse:min-h-11" onClick={onReset}>
      {t.reset}
    </button>
  ) : null;
  const countNode = shown(count) ? (
    <span className="shrink-0 whitespace-nowrap text-sm text-muted-foreground tabular-nums" aria-live="polite">
      {count}
    </span>
  ) : null;
  // Schmal steht die Trefferzahl nur beim Suchen/Filtern sichtbar (neben den aktiven Filtern), sonst nur vorgelesen.
  const filtered = (search?.value.trim() ?? '') !== '' || (activeFilterCount ?? 0) > 0 || hasActive;
  const countPlace = veitFilterBarCountPlacement(level, filtered);

  const metaRow = !inline && (hasActive || canReset || (countPlace === 'meta' && countNode)) ? (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {hasActive ? <ActiveFilterChips filters={activeFilters!} t={t} /> : null}
      {canReset ? resetButton : null}
      {countPlace === 'meta' && countNode ? <div className="ml-auto">{countNode}</div> : null}
    </div>
  ) : null;
  const chipsStrip = (className: string) => (
    <div className={`veit-scroll -mx-1 min-w-0 overflow-x-auto px-1 ${className}`.trim()} data-veit-swipe-ignore="">
      <div className="flex w-max items-center gap-2"><VeitFilterBarChipsProvider>{chips}</VeitFilterBarChipsProvider></div>
    </div>
  );

  return (
    <div
      role={search ? 'search' : 'group'}
      aria-label={ariaLabel ?? t.bar}
      className={`flex min-w-0 flex-col gap-2 ${sticky ? 'sticky top-0 z-10 bg-background py-2' : ''} ${className}`.trim()}
    >
      <VeitMeasureHost>
        {search ? <div ref={measure('search')} className="w-48" /> : null}
        {shown(chips) ? <div ref={measure('chips')} className="flex w-max items-center gap-2"><VeitFilterBarChipsProvider>{chips}</VeitFilterBarChipsProvider></div> : null}
        {has.filters ? <div ref={measure('filters')} className="flex w-max items-center gap-2">{filters}</div> : null}
        {has.sort ? <div ref={measure('sort')} className="w-max">{sortControl(undefined, true)}</div> : null}
        {period ? <div ref={measure('period')} className="w-max"><VeitPeriodNav period={period} t={t} /></div> : null}
        {countNode ? <div ref={measure('count')} className="w-max">{countNode}</div> : null}
        {shown(trailing) ? <div ref={measure('trailing')} className="flex w-max items-center gap-2">{trailing}</div> : null}
        {canReset ? <div ref={measure('reset')} className="w-max">{resetButton}</div> : null}
        {has.filters ? <div ref={measure('filterButton')} className="w-max">{filterButton()}</div> : null}
      </VeitMeasureHost>

      {/* Zeile 1: die Suche steht immer zuerst, damit sie bei einem Stufenwechsel nicht neu eingehängt wird (Fokus). */}
      <div ref={rootRef as RefObject<HTMLDivElement>} className="flex min-w-0 items-center gap-2">
        {search ? (
          <VeitSearchInput
            key="search"
            className={inline ? 'min-w-48 flex-1' : 'min-w-0 flex-1'}
            value={search.value}
            onChange={search.onChange}
            placeholder={search.placeholder}
            ariaLabel={search.ariaLabel}
            locale={locale}
            texts={texts}
          />
        ) : null}
        {inline && shown(chips) ? <div className="flex shrink-0 items-center gap-2"><VeitFilterBarChipsProvider>{chips}</VeitFilterBarChipsProvider></div> : null}
        {inline && has.filters ? <div className="flex shrink-0 items-center gap-2">{filters}</div> : null}
        {!sortInSheet ? sortControl() : null}
        {hasSheet ? filterButton(() => setSheetOpen(true)) : null}
        {(inline || level === 'split') && period ? <VeitPeriodNav period={period} t={t} /> : null}
        {!narrow ? countNode : null}
        {/* Ohne Suche: Chips (wischbar) statt Platzhalter in Zeile 1, wenn sie neben „Filter“ Platz haben. */}
        {!search ? (chipsInRow && shown(chips) ? chipsStrip('order-first flex-1') : <div className="flex-1" />) : null}
        {shown(trailing) ? <div className="flex shrink-0 items-center gap-2">{trailing}</div> : null}
        {inline ? resetButton : null}
      </div>

      {narrow && period ? <VeitPeriodNav period={period} t={t} fill /> : null}
      {!inline && !chipsInRow && shown(chips) ? chipsStrip('') : null}
      {metaRow}
      {countPlace === 'hidden' && countNode ? <span className="sr-only" aria-live="polite">{count}</span> : null}

      {hasSheet ? (
        <VeitEntityDialog
          open={sheetOpen}
          historyMode="overlay"
          variant="responsive"
          size="sm"
          title={t.filters}
          closeAriaLabel={t.close}
          unsavedChangesConfirm={null}
          bodyScrollable
          onClose={() => setSheetOpen(false)}
        >
          <div className="flex flex-col gap-4">
            {sortInSheet && has.sort ? <SheetField label={t.sort}>{(id) => sortControl(id)}</SheetField> : null}
            {has.filters ? <div className="flex flex-col gap-3">{filters}</div> : null}
            {hasActive ? <ActiveFilterChips filters={activeFilters!} t={t} /> : null}
            <SheetFooter t={t} onReset={canReset ? onReset : undefined} />
          </div>
        </VeitEntityDialog>
      ) : null}
    </div>
  );
}

/** `layout="aside"` neben dem Inhalt: alles untereinander, Filter immer sichtbar (kein Sheet). */
function AsideColumn({
  search,
  chips,
  filters,
  activeFilterCount,
  activeFilters,
  onReset,
  sort,
  period,
  count,
  trailing,
  sticky = false,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitFilterBarProps) {
  const t = useTexts(locale, texts);
  const sortId = useId();
  const canReset = onReset != null && ((activeFilterCount ?? 0) > 0 || (activeFilters?.length ?? 0) > 0);
  return (
    <div
      role={search ? 'search' : 'group'}
      aria-label={ariaLabel ?? t.bar}
      className={`flex min-w-0 flex-col gap-4 ${sticky ? 'sticky top-0 z-10 bg-background py-2' : ''} ${className}`.trim()}
    >
      {search ? (
        <VeitSearchInput
          value={search.value}
          onChange={search.onChange}
          placeholder={search.placeholder}
          ariaLabel={search.ariaLabel}
          locale={locale}
          texts={texts}
        />
      ) : null}
      {sort && sort.items.length > 0 ? (
        <div className="flex flex-col gap-1">
          <label id={`${sortId}-label`} htmlFor={sort.variant === 'segmented' ? undefined : sortId} className="text-xs font-medium text-muted-foreground">
            {t.sort}
          </label>
          {sort.variant === 'segmented' ? (
            <SortSegments sort={sort} label={sort.ariaLabel ?? t.sort} fullWidth />
          ) : (
            <VeitSelect id={sortId} value={sort.value} onValueChange={sort.onChange} options={sort.items} />
          )}
        </div>
      ) : null}
      {period ? <VeitPeriodNav period={period} t={t} fill /> : null}
      {shown(chips) ? (
        <div className="veit-scroll min-w-0 overflow-x-auto" data-veit-swipe-ignore="">
          <div className="flex flex-wrap items-center gap-2"><VeitFilterBarChipsProvider>{chips}</VeitFilterBarChipsProvider></div>
        </div>
      ) : null}
      {shown(filters) ? <div className="flex flex-col gap-3">{filters}</div> : null}
      {(activeFilters?.length ?? 0) > 0 ? <ActiveFilterChips filters={activeFilters!} t={t} /> : null}
      {canReset || shown(count) || shown(trailing) ? (
        <div className="flex flex-wrap items-center gap-2">
          {shown(count) ? (
            <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">{count}</span>
          ) : null}
          {canReset ? (
            <button type="button" className="btn-ghost text-xs pointer-coarse:min-h-11" onClick={onReset}>
              {t.reset}
            </button>
          ) : null}
          {shown(trailing) ? <div className="ml-auto flex items-center gap-2">{trailing}</div> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Sortierung als segmentierte Gruppe (`sort.variant="segmented"`), inhaltsbreit neben der Suche. */
function SortSegments({ sort, label, fullWidth = false }: { sort: VeitFilterBarSort; label: string; fullWidth?: boolean }) {
  return (
    <div className={fullWidth ? 'flex min-w-0' : 'flex min-w-0 shrink'}>
      <VeitTabBar
        variant="segmented"
        value={sort.value}
        onChange={sort.onChange}
        items={sort.items.map((item) => ({ id: item.value, label: item.label, disabled: item.disabled }))}
        ariaLabel={label}
        fullWidth={fullWidth}
      />
    </div>
  );
}

function SheetField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
      {children(id)}
    </div>
  );
}

function SheetFooter({ t, onReset }: { t: VeitFilterBarTexts; onReset?: () => void }) {
  const dismiss = useVeitDialogDismiss();
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
      {onReset ? (
        <button type="button" className="btn-ghost pointer-coarse:min-h-11" onClick={onReset}>
          {t.reset}
        </button>
      ) : (
        <span />
      )}
      <button type="button" className="btn-primary pointer-coarse:min-h-11" onClick={() => dismiss()}>
        {t.done}
      </button>
    </div>
  );
}

function ActiveFilterChips({ filters, t }: { filters: readonly VeitFilterBarActiveFilter[]; t: VeitFilterBarTexts }) {
  return (
    <ul className="m-0 flex min-w-0 list-none flex-wrap items-center gap-1.5 p-0" aria-label={t.activeFilters}>
      {filters.map((filter) => (
        <li key={filter.id} className="flex min-w-0">
          <button
            type="button"
            className="inline-flex min-w-0 touch-manipulation items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs text-foreground hover:bg-border/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
            aria-label={t.removeFilter.replace('{label}', filter.label)}
            onClick={filter.onRemove}
          >
            <span className="truncate">{filter.label}</span>
            <X className="size-3.5 shrink-0" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * „‹ Heute ›“ und die Beschriftung des Zeitraums. Wischen über die Beschriftung (Touch/Stift, `useVeitSwipe`) schaltet
 * zum vorherigen bzw. nächsten Zeitraum. `fill`: eigene Zeile, die Beschriftung nimmt den Rest.
 */
/**
 * Zeitraum „‹ Heute ›“ mit Beschriftung; auch von `VeitToolShell` (`period`) genutzt. `compact` (schmale Leiste):
 * „‹ Beschriftung ›“ und „Heute“ als Icon-Knopf, damit die Beschriftung Platz hat.
 */
export function VeitPeriodNav({
  period,
  t,
  fill = false,
  compact = false,
}: {
  period: VeitFilterBarPeriod;
  t: VeitFilterBarTexts;
  fill?: boolean;
  compact?: boolean;
}) {
  const labelRef = useRef<HTMLDivElement>(null);
  const canPrev = period.canPrev ?? true;
  const canNext = period.canNext ?? true;
  const { bind } = useVeitSwipe({ ref: labelRef, onPrev: period.onPrev, onNext: period.onNext, canPrev, canNext });
  const { className: swipeClass, ...handlers } = bind;
  const shown = compact && period.shortLabel != null ? period.shortLabel : period.label;
  const prev = (
    <button type="button" className={ICON_BUTTON} aria-label={t.prevPeriod} disabled={!canPrev} onClick={period.onPrev}>
      <ChevronLeft className="size-4" aria-hidden />
    </button>
  );
  const next = (
    <button type="button" className={ICON_BUTTON} aria-label={t.nextPeriod} disabled={!canNext} onClick={period.onNext}>
      <ChevronRight className="size-4" aria-hidden />
    </button>
  );
  const today = period.onToday ? (
    compact ? (
      <button
        type="button"
        className={ICON_BUTTON}
        aria-label={t.today}
        title={t.today}
        disabled={period.isCurrent}
        onClick={period.onToday}
      >
        <CalendarCheck className="size-4" aria-hidden />
      </button>
    ) : (
      <button type="button" className="btn-secondary min-h-11 shrink-0 px-3" disabled={period.isCurrent} onClick={period.onToday}>
        {t.today}
      </button>
    )
  ) : null;
  const label = (
    <div className={`min-w-0 overflow-x-clip ${fill || compact ? 'flex-1' : ''}`.trim()}>
      <div
        ref={labelRef}
        {...handlers}
        className={`flex min-w-0 ${fill || compact ? 'justify-center' : ''} ${swipeClass}`.trim()}
        aria-live="polite"
      >
        {period.onPick ? (
          <button
            type="button"
            className="truncate rounded-md px-2 py-1 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
            aria-haspopup="dialog"
            title={t.pickPeriod}
            onClick={period.onPick}
          >
            {shown}
          </button>
        ) : (
          <span className="truncate px-2 py-1 text-sm font-semibold text-foreground">{shown}</span>
        )}
      </div>
    </div>
  );
  return (
    <div role="group" aria-label={t.pickPeriod} className={`flex min-w-0 items-center gap-1 ${fill || compact ? 'w-full' : 'shrink-0'}`}>
      {compact ? (
        <>
          {prev}
          {label}
          {next}
          {today}
        </>
      ) : (
        <>
          {prev}
          {today}
          {next}
          {label}
        </>
      )}
    </div>
  );
}

export type VeitPeriodSwipeAreaProps = {
  period: Pick<VeitFilterBarPeriod, 'onPrev' | 'onNext' | 'canPrev' | 'canNext'>;
  children: ReactNode;
  className?: string;
};

/**
 * Inhalt eines Zeitraums (Monat, Woche, Liste): waagrechtes Wischen (Touch/Stift) schaltet wie die Pfeile der
 * `VeitFilterBar` zum vorherigen bzw. nächsten Zeitraum. Schwellen und Rückfederung fest (`useVeitSwipe`).
 */
export function VeitPeriodSwipeArea({ period, children, className = '' }: VeitPeriodSwipeAreaProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { bind } = useVeitSwipe({
    ref,
    onPrev: period.onPrev,
    onNext: period.onNext,
    canPrev: period.canPrev ?? true,
    canNext: period.canNext ?? true,
  });
  const { className: swipeClass, ...handlers } = bind;
  return (
    <div className={`flex min-w-0 flex-col overflow-x-clip ${className}`.trim()}>
      <div ref={ref} {...handlers} className={`flex min-h-0 min-w-0 flex-1 flex-col ${swipeClass}`}>
        {children}
      </div>
    </div>
  );
}

function shown(node: ReactNode): boolean {
  return node != null && node !== false && node !== '';
}
