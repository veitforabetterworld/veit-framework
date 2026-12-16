import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useVeitSwipe } from '@veit/react-dnd';
import { useManagedOverlayDialogBinding, VeitOverlayDialog } from '@veit/react-dialog';

import { VeitBackButton } from './VeitBackButton.js';
import { veitSplitDetailFrame } from './veitCompact.js';
import { VeitHead } from './VeitHead.js';
import { VeitMetaParts, type VeitMetaPart } from './VeitListItem.js';
import { useVeitWidthAtLeast } from './useVeitWidthAtLeast.js';
import { veitLayoutTextsFor, type VeitLayoutTexts } from './veitLayoutTexts.js';
import {
  resolveVeitSplitViewLayout,
  VEIT_SPLIT_TWO_COLUMN_PX,
  veitSplitEdgeSwipe,
  type VeitSplitNarrowDetail,
} from './veitSplitViewLogic.js';
import { useVeitToolShellDetailFocus } from './veitToolShellDetail.js';

export type VeitSplitViewHeader = {
  title: ReactNode;
  /** Neben dem Titel, z. B. ein `VeitStatusBadge` (Status des gewählten Eintrags). */
  badge?: ReactNode;
  /** Unterzeile direkt unter dem Titel (z. B. Ort, Zeitraum); `meta` steht darunter. */
  subtitle?: ReactNode;
  /** Unter dem Titel; als Array Teile mit „·“ dazwischen (wie `VeitListItem meta`). */
  meta?: ReactNode | readonly VeitMetaPart[];
  /** Vor dem Titel, z. B. ein Avatar. */
  leading?: ReactNode;
  /** Zahl neben dem Titel (nur Listenkopf sinnvoll). */
  count?: number;
  /** Knöpfe rechts (passen sie nicht, stehen sie unter dem Titel). */
  actions?: ReactNode;
};

export type VeitSplitViewProps = {
  /** Die Liste (z. B. `VeitList` mit `VeitListItem`); Auswahl führt im Host zur Route `/…/:id`. */
  list: ReactNode;
  /** Kopf über der Liste (Titel, Zähler, Aktionen wie „Hinzufügen“). */
  listHeader?: VeitSplitViewHeader;
  /** Inhalt des ausgewählten Eintrags. */
  detail?: ReactNode;
  /** Kopf über dem Detail; schmal steht davor der Zurück-Knopf. */
  detailHeader?: VeitSplitViewHeader;
  /** Ausgewählter Eintrag (aus der Route); `null`/`undefined` = keine Auswahl. */
  selectedId?: string | number | null;
  /** Zurück zur Liste (Host-Navigation zur Listen-Route). Auch Wischen vom linken Rand und Schließen des Sheets. */
  onBack: () => void;
  /** Breit ohne Auswahl im Detail (z. B. `VeitEmptyState`). */
  emptyDetail?: ReactNode;
  /** Schmal: Detail als eigene Seite (`page`, Standard) oder als Sheet über der Liste (`sheet`). */
  narrowDetail?: VeitSplitNarrowDetail;
  /** Füllt die Höhe des Elternteils; nur Liste und Detail scrollen innen (Chat, lange Listen). */
  fill?: boolean;
  /**
   * Das Detail ist eine füllende Fläche (z. B. `VeitChat`): ohne Innenabstand und ohne eigenes Scrollen, der Inhalt
   * bekommt die ganze Höhe und bringt seine Abstände selbst mit. Meist mit `fill`.
   */
  detailFill?: boolean;
  /** Name der Liste für Screenreader, wenn `listHeader` keinen Titel hat. */
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitLayoutTexts>;
  className?: string;
};

const COLUMN = 'card flex min-h-0 min-w-0 flex-col overflow-hidden p-0';
/** Detail als eigene Seite (schmal): ohne Karte, bündig mit dem Seitenrand. */
const BARE_COLUMN = 'flex min-h-0 min-w-0 flex-col';

function hasNode(node: ReactNode): boolean {
  return node != null && node !== false && node !== '';
}

/**
 * Unterzeile und Meta eines Kopfes als Beschreibung (`undefined`, wenn beides fehlt). `oneLine` (Detail randlos):
 * beides in einer gekürzten Zeile, „Unterzeile · Meta“.
 */
function headerDescription(header: VeitSplitViewHeader, oneLine = false): ReactNode {
  const meta =
    header.meta == null ? undefined : Array.isArray(header.meta) ? (
      <VeitMetaParts parts={header.meta as readonly VeitMetaPart[]} />
    ) : (
      (header.meta as ReactNode)
    );
  const hasSubtitle = hasNode(header.subtitle);
  if (oneLine) {
    if (!hasSubtitle && !hasNode(meta)) return undefined;
    return (
      <div className="truncate">
        {hasSubtitle ? <span className="text-foreground">{header.subtitle}</span> : null}
        {hasSubtitle && hasNode(meta) ? <span aria-hidden>{'\u00a0· '}</span> : null}
        {meta}
      </div>
    );
  }
  if (!hasSubtitle) return meta;
  if (!hasNode(meta)) return header.subtitle;
  return (
    <>
      <div className="text-foreground">{header.subtitle}</div>
      <div className="text-xs">{meta}</div>
    </>
  );
}

function Header({
  header,
  headingId,
  back,
  bare = false,
}: {
  header: VeitSplitViewHeader;
  headingId: string;
  back?: ReactNode;
  /** Detail randlos: bündig mit dem Seitenrand, 8 px oben/unten, Meta einzeilig. */
  bare?: boolean;
}) {
  const leading =
    back != null || header.leading != null ? (
      <span className="inline-flex items-center gap-3">
        {back}
        {header.leading}
      </span>
    ) : undefined;
  return (
    <VeitHead
      level={2}
      size={{ kind: 'panel' }}
      headingId={headingId}
      title={header.title}
      description={headerDescription(header, bare)}
      leading={leading}
      badge={header.badge}
      count={header.count}
      actions={header.actions}
      className={`shrink-0 border-b border-border/60 ${bare ? 'py-2' : 'px-4 py-3'}`}
    />
  );
}

/**
 * Liste + Detail mit Auswahl (Komponentenplan Nr. 16). Passen Liste (ein Viertel, 260–360 px) und Detail (ab
 * 440 px) nebeneinander, stehen sie in zwei Spalten; sonst ist die Liste die Seite und das Detail eine eigene Ansicht
 * mit Zurück (`narrowDetail="page"`, Wischen vom linken Rand = Zurück) oder ein Sheet über der Liste (`sheet`).
 * Gemessen wird der eigene Container; Maße und Schwellen sind fest (Grundregel 6), es gibt kein `listWidth`.
 *
 * Die Auswahl gehört der URL: Der Host rendert die Route `/…/:id`, gibt `selectedId` und `detail` herein und
 * navigiert in `onBack` zur Liste zurück. Browser-Zurück schließt so auch das Detail.
 */
export function VeitSplitView({
  list,
  listHeader,
  detail,
  detailHeader,
  selectedId,
  onBack,
  emptyDetail,
  narrowDetail = 'page',
  fill = false,
  detailFill = false,
  ariaLabel,
  locale,
  texts: textOverrides,
  className = '',
}: VeitSplitViewProps) {
  const texts = veitLayoutTextsFor(locale, textOverrides);
  const { ref: rootRef, atLeast: twoColumn } = useVeitWidthAtLeast<HTMLDivElement>(VEIT_SPLIT_TWO_COLUMN_PX);
  const selected = selectedId != null;
  const layout = resolveVeitSplitViewLayout({ twoColumn, selected, narrowDetail });
  const baseId = useId();
  const listHeadingId = `${baseId}-list`;
  const detailHeadingId = `${baseId}-detail`;

  // Schmal: Wischen vom linken Rand des Details = Zurück (Grundregel 6: Rand und Schwellen fest).
  const swipeRef = useRef<HTMLDivElement>(null);
  const { bind } = useVeitSwipe({ ref: swipeRef, onPrev: onBack, canPrev: layout.kind === 'detail', canNext: false });
  const { className: swipeClass, onPointerDown, ...swipeHandlers } = bind;
  const edgePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    const left = swipeRef.current?.getBoundingClientRect().left ?? 0;
    if (veitSplitEdgeSwipe(event.clientX, left)) onPointerDown(event);
  };

  // Wechsel Liste → Detail auf schmalem Container: Fokus auf das Detail, damit Screenreader und Tastatur folgen.
  const detailRef = useRef<HTMLElement>(null);
  useVeitToolShellDetailFocus(layout.kind === 'detail');
  const previousKind = useRef(layout.kind);
  useEffect(() => {
    if (layout.kind === 'detail' && previousKind.current === 'list') detailRef.current?.focus({ preventScroll: true });
    previousKind.current = layout.kind;
  }, [layout.kind]);

  // Schmal mit `sheet`: Detail als Dialog über der Liste (unten als Sheet). Schließen = `onBack`.
  const sheetBinding = useManagedOverlayDialogBinding(layout.kind === 'sheet', onBack);

  const scrollBody = fill ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain' : '';

  const listColumn = (
    <section
      aria-labelledby={listHeader ? listHeadingId : undefined}
      aria-label={listHeader ? undefined : (ariaLabel ?? texts.list)}
      className={`${COLUMN}${fill ? ' h-full' : ''}`}
    >
      {listHeader ? <Header header={listHeader} headingId={listHeadingId} /> : null}
      <div className={`p-2 ${scrollBody}`.trim()}>{list}</div>
    </section>
  );

  const backButton = <VeitBackButton onBack={onBack} ariaLabel={texts.back} />;

  // Schmal als eigene Seite randlos: keine Karte im Seitenrand, Kopf und Inhalt bündig mit dem Rand der Seite.
  const bare = veitSplitDetailFrame(layout.kind) === 'bare';
  const detailColumn = (narrow: boolean) => (
    <section
      ref={detailRef}
      tabIndex={-1}
      aria-labelledby={detailHeader ? detailHeadingId : undefined}
      aria-label={detailHeader ? undefined : texts.detail}
      className={`${bare ? BARE_COLUMN : COLUMN} outline-none${fill ? ' h-full' : ''}`}
    >
      {detailHeader ? (
        <Header header={detailHeader} headingId={detailHeadingId} back={narrow ? backButton : undefined} bare={bare} />
      ) : narrow ? (
        <div className={`shrink-0 border-b border-border/60 ${bare ? 'py-2' : 'px-4 py-3'}`}>{backButton}</div>
      ) : null}
      <div className={detailFill && selected ? 'flex min-h-0 flex-1 flex-col' : `${bare ? 'py-4' : 'p-4'} ${scrollBody}`.trim()}>
        {selected ? detail : emptyDetail}
      </div>
    </section>
  );

  const root = `min-w-0${fill ? ' h-full min-h-0' : ''} ${className}`.trim();

  if (layout.kind === 'split') {
    return (
      <div ref={rootRef} className={root}>
        <div className={`grid grid-cols-veit-split gap-4${fill ? ' h-full min-h-0 grid-rows-1' : ' items-start'}`}>
          {listColumn}
          {detailColumn(false)}
        </div>
      </div>
    );
  }

  if (layout.kind === 'detail') {
    return (
      <div ref={rootRef} className={`${root} overflow-x-clip`}>
        <div
          ref={swipeRef}
          {...swipeHandlers}
          onPointerDown={edgePointerDown}
          className={`min-w-0 ${swipeClass}${fill ? ' h-full min-h-0' : ''}`}
        >
          {detailColumn(true)}
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className={root}>
      {listColumn}
      {narrowDetail === 'sheet' ? (
        <VeitOverlayDialog
          binding={sheetBinding}
          title={detailHeader?.title ?? texts.detail}
          description={detailHeader ? headerDescription(detailHeader) : undefined}
          closeAriaLabel={texts.back}
          variant="responsive"
          unsavedChangesConfirm={null}
        >
          {detailHeader?.badge != null || detailHeader?.actions != null ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {detailHeader.badge}
              {detailHeader.actions}
            </div>
          ) : null}
          {detail}
        </VeitOverlayDialog>
      ) : null}
    </div>
  );
}
