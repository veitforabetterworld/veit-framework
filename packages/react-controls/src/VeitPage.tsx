import { useRef, useState, type ReactNode, type RefObject } from 'react';

import { useVeitContainerStage, VeitContainerStageProvider } from './useVeitContainerStage.js';
import { VeitPageAsideProvider } from './veitPageAside.js';
import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import type { VeitContainerStage } from './veitContainerStage.js';
import { readInnerWidth } from './veitFit.js';
import { resolveVeitPageAsideBeside, type VeitBreadcrumb, type VeitPageAsideWidth } from './veitHeadLayout.js';
import type { VeitMenuNavigate } from './VeitMenuBar.js';
import { VeitPageHeader, type VeitPageHeaderSize } from './VeitPageHeader.js';
import type { VeitPageTexts } from './veitPageTexts.js';

import { useVeitPageWidth, VEIT_PAGE_WIDTH_CLASS as WIDTH, type VeitPageWidth } from './veitPageWidth.js';

export type { VeitPageWidth } from './veitPageWidth.js';

/** Rand der Seite je Containerstufe: 16 / 24 / 32 px. */
const PADDING: Record<VeitContainerStage, string> = {
  compact: 'p-4',
  medium: 'p-6',
  wide: 'p-8',
};

const ASIDE_WIDTH: Record<VeitPageAsideWidth, string> = {
  sm: 'w-72',
  md: 'w-88',
};

export type VeitPageProps = {
  /** Mit Titel (oder Brotkrumen) beginnt die Seite mit einem `VeitPageHeader`. */
  title?: ReactNode;
  description?: ReactNode;
  /** Knöpfe rechts im Kopf (passen sie nicht neben den Titel, darunter). */
  actions?: ReactNode;
  /** Vor dem Titel, z. B. ein Zurück-Knopf. */
  leading?: ReactNode;
  /** Kleine Zeile über dem Titel (Rubrik). */
  eyebrow?: ReactNode;
  /** Übergeordnete Seiten über dem Titel; kompakt nur „‹ Elternteil“. */
  breadcrumbs?: readonly VeitBreadcrumb[];
  /** Größe des Titels (`display`: Hero). */
  headerSize?: VeitPageHeaderSize;
  /** Neben dem Titel, z. B. ein `VeitStatusBadge`. */
  badge?: ReactNode;
  /** Zahl neben dem Titel. */
  count?: number;
  /** Navigation der Brotkrumen ohne Seitenwechsel (`useVeitNavigate()` aus `@veit/react-navigation`). */
  onNavigate?: VeitMenuNavigate;
  locale?: string;
  texts?: Partial<VeitPageTexts>;
  /**
   * Begleitspalte ohne Auswahl (Überblick, Filter, Kartenausschnitt). Neben dem Inhalt, wenn Hauptspalte (≥ 36 rem)
   * und Spalte nebeneinander passen; sonst über (`start`) bzw. unter (`end`) dem Inhalt.
   */
  aside?: ReactNode;
  asidePosition?: 'start' | 'end';
  /** `sm` 18 rem, `md` 22 rem. */
  asideWidth?: VeitPageAsideWidth;
  /** Spalte bleibt beim Scrollen stehen (nur nebeneinander). */
  asideSticky?: boolean;
  /** Höchstbreite der Seite (mit Begleitspalte). */
  /** Ohne Angabe die Breite des Rahmens (`VeitPageWidthProvider`, z. B. `VeitAdminLayout width`), sonst `default`. */
  width?: VeitPageWidth;
  /** false: kein eigener Rand, wenn das umgebende Layout den Inhalt schon einrückt. */
  padded?: boolean;
  /**
   * Füllt die Höhe des Elternteils (Arbeitsplatz mit `VeitSplitView fill`, Chat): der Inhalt unter dem Kopf bekommt
   * die restliche Höhe, die Seite selbst scrollt nicht.
   */
  fill?: boolean;
  className?: string;
  children?: ReactNode;
};

function readRemPx(): number {
  if (typeof document === 'undefined') return 16;
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

/** Misst den Inhaltsbereich und entscheidet (mit Hysterese), ob die Begleitspalte daneben steht. */
function useAsideBeside(ref: RefObject<HTMLElement | null>, active: boolean, asideWidth: VeitPageAsideWidth): boolean {
  const [beside, setBeside] = useState(false);
  useVeitIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!active || el == null || typeof ResizeObserver === 'undefined') return;
    const update = () => setBeside((prev) => resolveVeitPageAsideBeside(readInnerWidth(el), asideWidth, readRemPx(), prev));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active, asideWidth]);
  return active && beside;
}

/**
 * Seitencontainer: zentrierte Spalte mit Rand nach Containerstufe (16/24/32 px), optional mit Kopf
 * (`VeitPageHeader`) und Begleitspalte (`aside`). Gemessen wird der eigene Container, nicht der Viewport.
 */
export function VeitPage({
  title,
  description,
  actions,
  leading,
  eyebrow,
  breadcrumbs,
  headerSize,
  badge,
  count,
  onNavigate,
  locale,
  texts,
  aside,
  asidePosition = 'end',
  asideWidth = 'sm',
  asideSticky = false,
  width: widthProp,
  padded = true,
  fill = false,
  className = '',
  children,
}: VeitPageProps) {
  // Ohne eigene Breite gilt die des Rahmens (`VeitPageWidthProvider`, z. B. `VeitAdminLayout width`), sonst `default`.
  const inheritedWidth = useVeitPageWidth();
  const width = widthProp ?? inheritedWidth ?? 'default';
  // Gemessen wird die äußere Hülle ohne eigenes Padding: der Rand hängt von der Stufe ab und darf sie nicht ändern.
  const outerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const stage = useVeitContainerStage(outerRef);
  const hasAside = aside != null && aside !== false;
  const beside = useAsideBeside(bodyRef, hasAside, asideWidth);
  const hasHeader = (title != null && title !== false && title !== '') || (breadcrumbs != null && breadcrumbs.length > 0);

  const asideNode = hasAside ? (
    <aside
      className={
        beside
          ? `flex shrink-0 flex-col gap-6 ${ASIDE_WIDTH[asideWidth]} ${asideSticky ? 'sticky top-4 self-start' : ''}`.trim()
          : 'flex min-w-0 flex-col gap-6'
      }
    >
      <VeitPageAsideProvider beside={beside}>{aside}</VeitPageAsideProvider>
    </aside>
  ) : null;

  return (
    <div ref={outerRef} className={`mx-auto w-full min-w-0 ${WIDTH[width]}${fill ? ' h-full min-h-0' : ''} ${className}`.trim()}>
      <div className={`flex min-w-0 flex-col gap-6${fill ? ' h-full min-h-0' : ''} ${padded ? PADDING[stage] : ''}`.trim()}>
        {hasHeader ? (
          <VeitContainerStageProvider stage={stage}>
            <VeitPageHeader
              title={title}
              description={description}
              leading={leading}
              actions={actions}
              eyebrow={eyebrow}
              breadcrumbs={breadcrumbs}
              size={headerSize}
              badge={badge}
              count={count}
              onNavigate={onNavigate}
              locale={locale}
              texts={texts}
            />
          </VeitContainerStageProvider>
        ) : null}
        {hasAside ? (
          <div ref={bodyRef} className={`flex min-w-0 gap-6 ${beside ? 'flex-row items-start' : 'flex-col'}`}>
            {asidePosition === 'start' ? asideNode : null}
            <div className={`flex min-w-0 flex-col gap-6 ${beside ? 'flex-1' : ''}`.trim()}>{children}</div>
            {asidePosition === 'end' ? asideNode : null}
          </div>
        ) : fill ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
