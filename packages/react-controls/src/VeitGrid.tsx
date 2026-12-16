import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { readVeitGridMetrics, veitGridColumns, veitGridSpan, type VeitGridItemKind, type VeitGridSpan } from './veitGridLogic.js';

/** Spaltenvorlage je Art und Stufe (Tokens aus theme.css, siehe docs/components/fundament.md). */
const GRID_CLASS: Record<VeitGridItemKind, string> = {
  choice:
    'grid-cols-veit-choice-compact gap-grid-choice @stage-medium:grid-cols-veit-choice-medium @stage-wide:grid-cols-veit-choice-wide',
  'choice-icon':
    'grid-cols-veit-choice-icon-compact gap-grid-choice-icon @stage-medium:grid-cols-veit-choice-icon-medium @stage-wide:grid-cols-veit-choice-icon-wide',
  stat: 'grid-cols-veit-stat-compact gap-grid-stat @stage-medium:grid-cols-veit-stat-medium @stage-wide:grid-cols-veit-stat-wide',
  tile: 'grid-cols-veit-tile-compact gap-grid-tile @stage-medium:grid-cols-veit-tile-medium @stage-wide:grid-cols-veit-tile-wide',
  card: 'grid-cols-veit-card-compact gap-grid-card @stage-medium:grid-cols-veit-card-medium @stage-wide:grid-cols-veit-card-wide',
  media:
    'grid-cols-veit-media-compact gap-grid-media @stage-medium:grid-cols-veit-media-medium @stage-wide:grid-cols-veit-media-wide',
  companion:
    'grid-cols-veit-companion-compact gap-grid-companion @stage-medium:grid-cols-veit-companion-medium @stage-wide:grid-cols-veit-companion-wide',
};

const SPAN_CLASS = { 1: '', 2: 'col-span-2', full: 'col-span-full' } as const;

type VeitGridContextValue = {
  item: VeitGridItemKind;
  /** Gemessene Spaltenzahl; `null` vor der ersten Messung (SSR, erstes Rendern). */
  columns: number | null;
  list: boolean;
};

const VeitGridContext = createContext<VeitGridContextValue | null>(null);

/** Art und Spaltenzahl des umgebenden `VeitGrid` (oder `null`), z. B. für `VeitPanelCard layout="auto"`. */
export function useVeitGrid(): VeitGridContextValue | null {
  return useContext(VeitGridContext);
}

export type VeitGridProps = {
  /** Art der Kinder; bestimmt Mindestbreite je Stufe, Höchstzahl Spalten und Abstand (fest, nicht überschreibbar). */
  item: VeitGridItemKind;
  /** `ul`/`ol` für Listen (Kinder werden zu `li`), sonst `div`. */
  as?: 'div' | 'ul' | 'ol';
  children: ReactNode;
  ariaLabel?: string;
  /** Lädt gerade nach (`aria-busy`). */
  busy?: boolean;
  /** Nur für die Platzierung (Abstand nach außen), nicht für das Raster selbst. */
  className?: string;
};

/**
 * Ein Raster für Karten, Kacheln, Kennzahlen und Auswahl (ersetzt VeitCardGrid, VeitStatGrid, VeitColumns und
 * WizardChoiceTileGroup). Die Spaltenzahl folgt aus der Breite des Containers und der festen Mindestbreite der Art;
 * die Stufe (kompakt/mittel/breit) wählt die Mindestbreite per Container-Query. Zusätzlich misst das Raster seine
 * Spalten, damit `VeitGrid.Item span={2}` bei einer Spalte keine Zusatzspalte erzeugt.
 */
function VeitGridRoot({ item, as: Tag = 'div', children, ariaLabel, busy, className = '' }: VeitGridProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState<number | null>(null);
  const list = Tag !== 'div';

  const update = useCallback(() => {
    const el = wrapperRef.current;
    if (el == null || typeof getComputedStyle === 'undefined') return;
    const style = getComputedStyle(el);
    const width = el.clientWidth - parseFloat(style.paddingLeft || '0') - parseFloat(style.paddingRight || '0');
    const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const metrics = readVeitGridMetrics(item, width, (name) => style.getPropertyValue(name), remPx);
    const next = metrics == null ? null : veitGridColumns(width, metrics);
    setColumns((prev) => (prev === next ? prev : next));
  }, [item]);

  useVeitIsomorphicLayoutEffect(() => {
    const el = wrapperRef.current;
    if (el == null || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => update());
    ro.observe(el);
    update();
    return () => ro.disconnect();
  }, [update]);

  const content = list
    ? Children.map(children, (child) =>
        child == null || child === false ? null : isValidElement(child) && child.type === VeitGridItem ? (
          child
        ) : (
          <VeitGridItem>{child}</VeitGridItem>
        ),
      )
    : children;

  return (
    <div ref={wrapperRef} className={`@container min-w-0 ${className}`.trim()}>
      <VeitGridContext.Provider value={{ item, columns, list }}>
        <Tag className={`m-0 grid list-none p-0 ${GRID_CLASS[item]}`} aria-label={ariaLabel} aria-busy={busy || undefined}>
          {content}
        </Tag>
      </VeitGridContext.Provider>
    </div>
  );
}

export type VeitGridItemProps = {
  /** Spalten: 1 (Standard), 2 (bei nur einer Spalte 1) oder `full` (ganze Zeile, z. B. eine Überschrift). */
  span?: VeitGridSpan;
  children: ReactNode;
};

/** Ein Feld im `VeitGrid`, nur nötig für `span` (in `ul`/`ol` wird jedes Kind ohnehin zu einem `li`). */
export function VeitGridItem({ span = 1, children }: VeitGridItemProps) {
  const grid = useContext(VeitGridContext);
  const Tag = grid?.list ? 'li' : 'div';
  const actual = veitGridSpan(span, grid?.columns ?? null);
  return <Tag className={`grid min-w-0 ${SPAN_CLASS[actual]}`.trim()}>{children}</Tag>;
}

export const VeitGrid = Object.assign(VeitGridRoot, { Item: VeitGridItem });
