import { horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { ChevronsLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  veitKanbanNestedBoardCollision,
  veitSortableDragBindings,
  veitSortableSurfaceClassName,
  VeitDroppableColumn,
  VeitNestedBoardDndShell,
  VeitSortableRegion,
  VeitSortableSplitItem,
  type VeitNestedBoardDndShellProps,
  type VeitSortableDragParts,
} from '@veit/react-dnd';

import { VeitCountBadge } from './VeitCountBadge.js';
import { VeitTabBar } from './VeitTabBar.js';
import { useVeitContainerStage } from './useVeitContainerStage.js';
import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { veitBoardColumnHead } from './veitCompact.js';
import {
  veitBoardActiveIndex,
  veitBoardColumnCollapsed,
  veitBoardColumnsMode,
  veitBoardColumnsTextsFor,
  type VeitBoardColumnsMode,
  type VeitBoardColumnsTexts,
} from './veitBoardColumnsLogic.js';

export type VeitBoardColumn = {
  id: string;
  /** Spaltenname: Kopf, Reiter (kompakt) und Streifen (eingeklappt). */
  title: string;
  /** Anzahl der Karten: im Kopf, am Reiter und am Streifen. */
  count?: number;
  /** Eingeklappt als 44-px-Streifen (nur mittel und breit; kompakt wählen die Reiter). */
  collapsed?: boolean;
  /** Knöpfe rechts im Spaltenkopf (z. B. Einstellungen der Liste). */
  actions?: ReactNode;
};

/**
 * Drag and Drop über `VeitNestedBoardDndShell` mit `veitKanbanNestedBoardCollision`: Spalten sind sortierbar als
 * `list-<id>` (Griff ist der Kopf), der Körper jeder Spalte ist die Ablage `col-<id>`. Karten registriert der Host im
 * Körper selbst (`VeitSortableRegion` mit `card-<id>`).
 */
export type VeitBoardColumnsDnd = Omit<VeitNestedBoardDndShellProps, 'children' | 'nestedCollision' | 'collisionDetection'> & {
  /** Spalten am Kopf verschieben (mittel und breit). */
  sortColumns?: boolean;
};

export type VeitBoardColumnsProps = {
  columns: readonly VeitBoardColumn[];
  /** Inhalt (Karten) einer Spalte; scrollt in der Spalte senkrecht. */
  renderColumn: (column: VeitBoardColumn) => ReactNode;
  /** Fuß einer Spalte unter dem scrollenden Inhalt (z. B. „Karte hinzufügen“). */
  renderFooter?: (column: VeitBoardColumn) => ReactNode;
  /** Ein-/Ausklappen; ohne Handler gibt es keinen Knopf. Den Zustand hält der Host (`collapsed` je Spalte). */
  onCollapse?: (id: string, collapsed: boolean) => void;
  dnd?: VeitBoardColumnsDnd;
  ariaLabel?: string;
  /** Sprache der eingebauten Texte (`de`, `en`, `de-DE` …). */
  locale?: string;
  texts?: Partial<VeitBoardColumnsTexts>;
  className?: string;
};

const WIDTH: Record<VeitBoardColumnsMode, string> = {
  pager: 'w-full',
  pair: 'w-board-half',
  row: 'w-board-column',
};

const HEAD_BUTTON =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11';

const VERTICAL_TEXT: CSSProperties = { writingMode: 'vertical-rl' };

/** Sortier-Teile einer Spalte, wenn DnD an ist. */
type SortableParts = {
  setNodeRef: (node: HTMLElement | null) => void;
  style: CSSProperties;
  isDragging: boolean;
  drag: VeitSortableDragParts;
  disabled: boolean;
};

type ColumnShared = {
  mode: VeitBoardColumnsMode;
  renderColumn: VeitBoardColumnsProps['renderColumn'];
  renderFooter?: VeitBoardColumnsProps['renderFooter'];
  onCollapse?: VeitBoardColumnsProps['onCollapse'];
  droppable: boolean;
  texts: VeitBoardColumnsTexts;
};

function ColumnView({ column, shared, sortable }: { column: VeitBoardColumn; shared: ColumnShared; sortable?: SortableParts }) {
  const { mode, renderColumn, renderFooter, onCollapse, droppable, texts } = shared;
  const dragBindings = sortable ? veitSortableDragBindings(sortable.drag, sortable.disabled) : {};
  const dragSurface = sortable ? veitSortableSurfaceClassName(sortable.disabled) : '';
  const lifted = sortable?.isDragging ? ' z-20 shadow-lg ring-2 ring-primary/30' : '';

  if (veitBoardColumnCollapsed(mode, column.collapsed)) {
    return (
      <button
        ref={sortable?.setNodeRef}
        style={sortable?.style}
        type="button"
        data-veit-board-column={column.id}
        aria-expanded={false}
        aria-label={`${column.title}: ${texts.expand}`}
        title={texts.expand}
        className={`flex w-board-strip shrink-0 snap-start flex-col items-center gap-2 self-stretch rounded-2xl border border-border bg-muted py-3 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${dragSurface}${lifted}`}
        onClick={() => onCollapse?.(column.id, false)}
        {...dragBindings}
      >
        {column.count != null ? <VeitCountBadge count={column.count} hideWhenZero={false} /> : null}
        <span className="min-h-0 truncate" style={VERTICAL_TEXT}>
          {column.title}
        </span>
      </button>
    );
  }

  const bodyTop = veitBoardColumnHead(mode) === 'tabs' ? ' pt-2.5' : '';
  const body = (
    <div className={`flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain px-2.5 pb-2.5${bodyTop}`}>
      {renderColumn(column)}
    </div>
  );
  const footer = renderFooter?.(column);
  return (
    <section
      ref={sortable?.setNodeRef}
      style={sortable?.style}
      data-veit-board-column={column.id}
      aria-label={column.title}
      className={`flex min-h-0 shrink-0 snap-start flex-col self-stretch overflow-hidden rounded-2xl border border-border bg-muted ${WIDTH[mode]}${lifted}`}
    >
      {veitBoardColumnHead(mode) === 'tabs' ? (
        // Kompakt nennen die Reiter Titel und Zahl; die Aktionen stehen rechts in der Reiterzeile.
        <h3 className="sr-only">{column.title}</h3>
      ) : (
        <header className="flex min-h-12 shrink-0 items-center gap-1 py-1.5 pr-1.5 pl-3">
          <div className={`flex min-h-9 min-w-0 flex-1 items-center gap-2 ${dragSurface}`} {...dragBindings}>
            <h3 className="m-0 min-w-0 truncate text-sm font-semibold text-foreground">{column.title}</h3>
            {column.count != null ? <VeitCountBadge count={column.count} hideWhenZero={false} /> : null}
          </div>
          {column.actions}
          {onCollapse != null && mode !== 'pager' ? (
            <button type="button" className={HEAD_BUTTON} aria-label={`${column.title}: ${texts.collapse}`} title={texts.collapse} onClick={() => onCollapse(column.id, true)}>
              <ChevronsLeft className="size-5" aria-hidden />
            </button>
          ) : null}
        </header>
      )}
      {droppable ? (
        <VeitDroppableColumn columnId={column.id} className="flex min-h-0 flex-1 flex-col">
          {body}
        </VeitDroppableColumn>
      ) : (
        body
      )}
      {footer != null ? <div className="shrink-0 px-2.5 pb-2.5">{footer}</div> : null}
    </section>
  );
}

function SortableColumn({ column, shared, sortColumns }: { column: VeitBoardColumn; shared: ColumnShared; sortColumns: boolean }) {
  const disabled = !sortColumns || shared.mode === 'pager';
  return (
    <VeitSortableSplitItem id={`list-${column.id}`} disabled={disabled}>
      {({ setNodeRef, rowStyle, isDragging, dragHandleParts }) => (
        <ColumnView column={column} shared={shared} sortable={{ setNodeRef, style: rowStyle, isDragging, drag: dragHandleParts, disabled }} />
      )}
    </VeitSortableSplitItem>
  );
}

/**
 * Kanban-Spalten (Komponentenplan Nr. 28) mit Stufen-Messung am eigenen Container: kompakt eine Spalte je Bildschirm
 * (Einrasten beim Wischen) mit Spalten-Reitern (`VeitTabBar overflow="scroll"` mit Zählern), mittel zwei Spalten,
 * breit feste Spaltenbreite (19 rem) und waagrecht scrollbar; eingeklappte Spalten als 44-px-Streifen (mittel, breit).
 * Mit `dnd` liegt alles in `VeitNestedBoardDndShell`. Breiten und Abstände sind fest (Grundregel 6).
 */
export function VeitBoardColumns({
  columns,
  renderColumn,
  renderFooter,
  onCollapse,
  dnd,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitBoardColumnsProps) {
  const t = { ...veitBoardColumnsTextsFor(locale), ...texts };
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const stage = useVeitContainerStage(rootRef);
  const mode = veitBoardColumnsMode(stage);
  const [activeId, setActiveId] = useState<string | undefined>(columns[0]?.id);
  const active = columns.some((column) => column.id === activeId) ? activeId! : columns[0]?.id;
  // Ziel eines Sprungs über die Reiter: Bis die Spalte erreicht ist, ändert das Scrollen den Reiter nicht.
  const jumpTarget = useRef<string | null>(null);
  const frame = useRef(0);

  const columnElement = useCallback((id: string | undefined) => {
    if (id == null) return null;
    return [...(scrollerRef.current?.querySelectorAll<HTMLElement>('[data-veit-board-column]') ?? [])].find((el) => el.dataset.veitBoardColumn === id) ?? null;
  }, []);

  const scrollToColumn = useCallback(
    (id: string | undefined, smooth: boolean) => {
      const scroller = scrollerRef.current;
      const el = columnElement(id);
      if (scroller == null || el == null) return;
      const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      scroller.scrollTo({ left: el.offsetLeft, behavior: smooth && !reduce ? 'smooth' : 'auto' });
    },
    [columnElement],
  );

  // Beim Wechsel in die Reiter-Darstellung die aktive Spalte zeigen.
  useVeitIsomorphicLayoutEffect(() => {
    if (mode === 'pager') scrollToColumn(active, false);
  }, [mode]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const onScroll = () => {
    if (mode !== 'pager') return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const scroller = scrollerRef.current;
      if (scroller == null) return;
      const els = [...scroller.querySelectorAll<HTMLElement>('[data-veit-board-column]')];
      const index = veitBoardActiveIndex(scroller.scrollLeft, els.map((el) => el.offsetLeft));
      const id = els[index]?.dataset.veitBoardColumn;
      if (id == null) return;
      if (jumpTarget.current != null) {
        if (id === jumpTarget.current) jumpTarget.current = null;
        return;
      }
      setActiveId(id);
    });
  };

  const pick = (id: string) => {
    setActiveId(id);
    jumpTarget.current = id;
    scrollToColumn(id, true);
  };

  const activeColumn = columns.find((column) => column.id === active);
  const shared: ColumnShared = { mode, renderColumn, renderFooter, onCollapse, droppable: dnd != null, texts: t };
  const label = ariaLabel ?? t.columns;
  const scrollerClass = `veit-scroll relative flex min-h-0 flex-1 items-stretch gap-board-gap overflow-x-auto overscroll-x-contain pb-1${
    mode === 'row' ? '' : ' snap-x snap-mandatory'
  }`;

  const layout = (
    <div ref={rootRef} role="region" aria-label={label} className={`flex h-full min-h-0 w-full min-w-0 flex-col gap-2${className ? ` ${className}` : ''}`}>
      {mode === 'pager' && columns.length > 0 ? (
        <div className="flex min-w-0 items-center gap-1">
          <div className="min-w-0 flex-1">
            <VeitTabBar
              value={active ?? ''}
              items={columns.map((column) => ({ id: column.id, label: column.title, count: column.count }))}
              onChange={pick}
              overflow="scroll"
              ariaLabel={label}
              locale={locale}
            />
          </div>
          {activeColumn?.actions != null ? (
            <div role="group" aria-label={activeColumn.title} className="flex shrink-0 items-center gap-1">
              {activeColumn.actions}
            </div>
          ) : null}
        </div>
      ) : null}
      <div ref={scrollerRef} className={scrollerClass} onScroll={onScroll}>
        {columns.map((column) =>
          dnd != null ? (
            <SortableColumn key={column.id} column={column} shared={shared} sortColumns={dnd.sortColumns === true} />
          ) : (
            <ColumnView key={column.id} column={column} shared={shared} />
          ),
        )}
      </div>
    </div>
  );

  if (dnd == null) return layout;
  const { sortColumns: _sortColumns, ...shell } = dnd;
  return (
    <VeitNestedBoardDndShell nestedCollision={veitKanbanNestedBoardCollision} {...shell}>
      <VeitSortableRegion items={columns.map((column) => `list-${column.id}`)} strategy={horizontalListSortingStrategy}>
        {layout}
      </VeitSortableRegion>
    </VeitNestedBoardDndShell>
  );
}
