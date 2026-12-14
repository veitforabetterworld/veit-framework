import type { ReactNode, RefObject } from 'react';

import type { VeitContainerStage } from './veitContainerStage.js';
import { veitHeadDescriptionClamp } from './veitCompact.js';
import { VeitCountBadge } from './VeitCountBadge.js';
import { resolveVeitHeadLayout, VEIT_HEAD_PARTS, type VeitHeadLayout } from './veitHeadLayout.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { useVeitFit } from './useVeitFit.js';
import { useVeitKnownStage } from './useVeitKnownStage.js';

/** Größe des Kopfes: Abschnitt (`VeitPanel`), Seite (`VeitPageHeader`) oder Seite groß (`display`, je Stufe). */
export type VeitHeadSize = { kind: 'panel' } | { kind: 'page' } | { kind: 'display'; stage: VeitContainerStage };

const DISPLAY_TEXT: Record<VeitContainerStage, string> = {
  compact: 'text-display-compact',
  medium: 'text-display-medium',
  wide: 'text-display-wide',
};

/** Schriftgröße und Zeilenhöhe des Titels; das Icon davor bekommt dieselbe, damit es mittig zur ersten Zeile sitzt. */
function titleText(size: VeitHeadSize): string {
  if (size.kind === 'panel') return 'text-base leading-6';
  if (size.kind === 'page') return 'text-2xl leading-8';
  return DISPLAY_TEXT[size.stage];
}

function titleWeight(size: VeitHeadSize): string {
  if (size.kind === 'panel') return 'font-semibold';
  if (size.kind === 'page') return 'font-semibold tracking-tight';
  return 'font-display font-bold tracking-tight';
}

export type VeitHeadProps = {
  level: 1 | 2 | 3 | 4;
  size: VeitHeadSize;
  /** id der Überschrift (für `aria-labelledby`). */
  headingId?: string;
  title: ReactNode;
  description?: ReactNode;
  leading?: ReactNode;
  badge?: ReactNode;
  count?: number;
  actions?: ReactNode;
  /** Farbe des Icons davor (Ton des Panels). */
  leadingClassName?: string;
  /**
   * Containerstufe, wenn der Aufrufer sie kennt (`VeitPageHeader`); sonst die bekannte Stufe (`useVeitKnownStage`).
   * Kompakt ist die Beschreibung auf zwei Zeilen gekürzt (voller Text als Tooltip, wenn sie ein Text ist).
   */
  stage?: VeitContainerStage | null;
  className?: string;
};

const HEADINGS = ['h1', 'h2', 'h3', 'h4'] as const;

/**
 * Gemeinsames Kopfmuster (Komponentenplan K8) von `VeitPageHeader` und `VeitPanel`: Icon, Titel, Zähler und Badge
 * in einer Zeile, Beschreibung darunter, Aktionen rechts daneben, wenn Titelzeile und Aktionen in eine Zeile passen
 * und eine Beschreibung daneben nicht schmaler als 320 px würde, sonst unter dem Titel (Passt-Messung mit `useVeitFit`, keine Breakpoints, kein `flex-wrap` der Zeile).
 */
export function VeitHead({
  level,
  size,
  headingId,
  title,
  description,
  leading,
  badge,
  count,
  actions,
  leadingClassName = '',
  stage: stageProp,
  className = '',
}: VeitHeadProps) {
  const known = useVeitKnownStage();
  const clampDescription = veitHeadDescriptionClamp(stageProp ?? known);
  const { level: layout, rootRef, measure } = useVeitFit<(typeof VEIT_HEAD_PARTS)[number], VeitHeadLayout>({
    parts: VEIT_HEAD_PARTS,
    resolve: resolveVeitHeadLayout,
    initial: 'inline',
  });
  const Heading = HEADINGS[level - 1]!;
  const text = titleText(size);
  const weight = titleWeight(size);
  const hasActions = actions != null && actions !== false;
  const hasDescription = description != null && description !== false;
  const inline = layout === 'inline' || !hasActions;
  const countBadge = count != null ? <VeitCountBadge count={count} /> : null;
  const extras = countBadge != null || badge != null;

  return (
    <div
      ref={rootRef as RefObject<HTMLDivElement | null>}
      className={`flex min-w-0 gap-x-3 gap-y-2 ${inline ? `flex-row ${hasDescription ? 'items-start' : 'items-center'}` : 'flex-col'} ${className}`.trim()}
    >
      {hasActions ? (
        <VeitMeasureHost>
          <div ref={measure('title')} className="flex w-max items-start gap-3">
            {leading != null ? <span className={`flex h-lh shrink-0 items-center ${text}`}>{leading}</span> : null}
            <div className="flex items-center gap-2">
              <span className={`${text} ${weight}`}>{title}</span>
              {countBadge}
              {badge}
            </div>
          </div>
          {hasDescription ? (
            <div ref={measure('description')} className="w-max text-sm">
              {description}
            </div>
          ) : null}
          <div ref={measure('actions')} className="flex w-max items-center gap-2">
            {actions}
          </div>
        </VeitMeasureHost>
      ) : null}
      <div className={`flex min-w-0 items-start gap-3 ${inline ? 'flex-1' : ''}`.trim()}>
        {leading != null ? (
          <span className={`flex h-lh shrink-0 items-center ${text} ${leadingClassName}`.trim()}>{leading}</span>
        ) : null}
        <div className="min-w-0 flex-1">
          {extras ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <Heading id={headingId} className={`m-0 min-w-0 text-foreground ${text} ${weight}`}>
                {title}
              </Heading>
              {countBadge}
              {badge}
            </div>
          ) : (
            <Heading id={headingId} className={`m-0 text-foreground ${text} ${weight}`}>
              {title}
            </Heading>
          )}
          {hasDescription ? (
            <div
              className={`mt-1 text-sm text-muted-foreground${clampDescription ? ' line-clamp-2' : ''}`}
              title={clampDescription && typeof description === 'string' ? description : undefined}
            >
              {description}
            </div>
          ) : null}
        </div>
      </div>
      {hasActions ? (
        <div className={`flex min-w-0 items-center gap-2 ${inline ? 'shrink-0' : 'flex-wrap'}`}>{actions}</div>
      ) : null}
    </div>
  );
}
