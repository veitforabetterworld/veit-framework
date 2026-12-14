import { ChevronLeft, ChevronRight, Maximize2, RotateCw } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useManagedOverlayDialog, VeitOverlayDialog } from '@veit/react-dialog';
import { useVeitSwipe } from '@veit/react-dnd';

import { useVeitContainerStage } from './useVeitContainerStage.js';
import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { VeitIconButton } from './VeitIconButton.js';
import { VeitLegendItems, type VeitLegendItem } from './VeitLegend.js';
import {
  resolveVeitChartLayout,
  veitChartAspectFor,
  veitChartHeight,
  veitChartIsPortrait,
  veitChartTextsFor,
  type VeitChartAspect,
  type VeitChartLayout,
  type VeitChartTexts,
} from './veitChart.js';
import type { VeitContainerStage } from './veitContainerStage.js';
import { veitChartExpandPlacement } from './veitCompact.js';

/** Was die Zeichnung des Hosts bekommt. */
export type VeitChartRenderContext = {
  /** Zeichenfläche in px (ganze Zahlen). Vor der ersten Messung wird nichts gezeichnet. */
  width: number;
  height: number;
  /** Kurz für `stage === 'compact'`. */
  compact: boolean;
  stage: VeitContainerStage;
  /** Zeichnung im Vollbild-Dialog (die Fläche im Seiteninhalt bleibt darunter bestehen). */
  fullscreen: boolean;
  /** Beschriftung, Marken, zweite Achse, Tooltip und Legende je Stufe (fest, `resolveVeitChartLayout`). */
  layout: VeitChartLayout;
};

/** Zeitraum vor/zurück (wie `period` der Filterleiste): Knöpfe neben den Werkzeugen und Wischen über die Zeichnung. */
export type VeitChartPeriod = {
  /** Aktueller Zeitraum zwischen den Knöpfen (z. B. „3.–9. Dez.“). */
  label?: ReactNode;
  onPrev?: () => void;
  onNext?: () => void;
  /** Standard: Rückruf vorhanden. */
  canPrev?: boolean;
  canNext?: boolean;
};

export type VeitChartFrameProps = {
  title?: ReactNode;
  /** Zeile unter dem Titel (z. B. „Durchgezogen: Messwerte · Gestrichelt: Prognose“). */
  caption?: ReactNode;
  /** Überschriftenebene des Titels (Standard 3, im `VeitPanel` mit Titel meist ohne `title`). */
  headingLevel?: 2 | 3 | 4;
  /** Name der Grafik, wenn `title` fehlt oder kein Text ist. */
  ariaLabel?: string;
  /** Werkzeuge über der Zeichnung: Zeitraum und Parameter als Segmente (`VeitTabBar variant="segmented"`) u. Ä. */
  tools?: ReactNode;
  /** Ablesezeile über der Zeichnung (Zeit · Wert · Zusatz); ersetzt auf kompakter Stufe den Tooltip. */
  readout?: ReactNode;
  /** Legende unter der Zeichnung; kompakt als Chips. */
  legend?: readonly VeitLegendItem[];
  /** Seitenverhältnis (Breite / Höhe) je Stufe; Standard 4:3 / 16:8 / 16:7. */
  aspect?: Partial<VeitChartAspect>;
  /** Vollbild-Knopf auf kompakter Stufe (Standard an, Nutzerentscheidung Frage 8). */
  fullscreen?: boolean;
  /** Eigene Vergrößerung (z. B. Detailseite) statt des Vollbild-Dialogs; der Knopf steht dann auf jeder Stufe. */
  onExpand?: () => void;
  period?: VeitChartPeriod;
  locale?: string;
  texts?: Partial<VeitChartTexts>;
  className?: string;
  /** Zeichnung des Hosts (SVG, Canvas …) für die gemessene Fläche. */
  children: (context: VeitChartRenderContext) => ReactNode;
};

type Size = { width: number; height: number };

/** Innenmaße eines Elements (ResizeObserver), ganzzahlig. */
function useElementSize(ref: RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useVeitIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const width = Math.floor(element.clientWidth);
      const height = Math.floor(element.clientHeight);
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function PeriodNav({ period, t }: { period: VeitChartPeriod; t: VeitChartTexts }) {
  const canPrev = period.canPrev ?? Boolean(period.onPrev);
  const canNext = period.canNext ?? Boolean(period.onNext);
  return (
    <div className="flex min-w-0 items-center gap-1">
      <VeitIconButton
        variant="ghost"
        size="sm"
        className="pointer-coarse:size-11"
        label={t.previous}
        icon={<ChevronLeft className="size-4" aria-hidden />}
        disabled={!canPrev}
        onClick={period.onPrev}
      />
      {period.label != null ? (
        <span className="min-w-0 truncate text-sm font-medium tabular-nums text-foreground" aria-live="polite">
          {period.label}
        </span>
      ) : null}
      <VeitIconButton
        variant="ghost"
        size="sm"
        className="pointer-coarse:size-11"
        label={t.next}
        icon={<ChevronRight className="size-4" aria-hidden />}
        disabled={!canNext}
        onClick={period.onNext}
      />
    </div>
  );
}

/** `end`: am Ende der Zeile (z. B. der Vollbild-Knopf, wenn es keinen Titel gibt). */
function ToolsRow({ tools, period, t, end }: { tools?: ReactNode; period?: VeitChartPeriod; t: VeitChartTexts; end?: ReactNode }) {
  if (tools == null && period == null) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {tools}
      {period ? <PeriodNav period={period} t={t} /> : null}
      {end != null ? <div className="ms-auto flex shrink-0">{end}</div> : null}
    </div>
  );
}

function Readout({ readout, end }: { readout?: ReactNode; end?: ReactNode }) {
  if (readout == null) return null;
  const line = (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-live="polite">
      {readout}
    </div>
  );
  if (end == null) return line;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="min-w-0 flex-1">{line}</div>
      <div className="flex shrink-0">{end}</div>
    </div>
  );
}

/** Zeichenfläche mit Wischen für den Zeitraum; die Höhe kommt von außen (Seitenverhältnis oder Vollbild). */
function Plot({
  height,
  fill,
  period,
  render,
}: {
  height?: number;
  fill?: boolean;
  period?: VeitChartPeriod;
  render: (size: Size) => ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(boxRef);
  const swipe = useVeitSwipe({
    ref: swipeRef,
    onPrev: period?.onPrev,
    onNext: period?.onNext,
    canPrev: period?.canPrev,
    canNext: period?.canNext,
  });
  const swipeable = period != null && (period.onPrev != null || period.onNext != null);
  const drawn = size.width > 0 && size.height > 0 ? render(size) : null;
  return (
    <div
      ref={boxRef}
      className={`relative w-full min-w-0 overflow-hidden ${fill ? 'min-h-0 flex-1' : ''}`.trim()}
      style={fill ? undefined : { height }}
    >
      {swipeable ? (
        <div ref={swipeRef} {...swipe.bind} className={`${swipe.bind.className} absolute inset-0`}>
          {drawn}
        </div>
      ) : (
        <div className="absolute inset-0">{drawn}</div>
      )}
    </div>
  );
}

/** Versucht beim Öffnen des Vollbilds quer zu drehen (nur wo der Browser es erlaubt), gibt es beim Schließen frei. */
function useLandscapeWhileOpen(open: boolean) {
  useEffect(() => {
    if (!open || typeof screen === 'undefined') return;
    const orientation = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    if (!orientation?.lock) return;
    orientation.lock('landscape').catch(() => {
      // Ohne Vollbild-API (die meisten Browser) bleibt es beim Hinweis „Gerät quer halten“.
    });
    return () => {
      try {
        orientation.unlock?.();
      } catch {
        // nichts gesperrt
      }
    };
  }, [open]);
}

function FullscreenBody({
  tools,
  readout,
  legend,
  period,
  t,
  children,
}: Pick<VeitChartFrameProps, 'tools' | 'readout' | 'legend' | 'period' | 'children'> & { t: VeitChartTexts }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stage = useVeitContainerStage(rootRef);
  const outer = useElementSize(rootRef);
  const layout = resolveVeitChartLayout(stage);
  const portrait = veitChartIsPortrait(outer.width, outer.height);
  return (
    <div ref={rootRef} className="flex h-chart-fullscreen min-h-0 min-w-0 flex-col gap-3">
      {portrait ? (
        <p className="m-0 flex items-center gap-2 text-xs text-muted-foreground">
          <RotateCw className="size-4 shrink-0" aria-hidden />
          {t.rotate}
        </p>
      ) : null}
      <ToolsRow tools={tools} period={period} t={t} />
      <Readout readout={readout} />
      <Plot
        fill
        period={period}
        render={({ width, height }) =>
          children({ width, height, compact: stage === 'compact', stage, fullscreen: true, layout })
        }
      />
      {legend && legend.length > 0 ? <VeitLegendItems items={legend} look={layout.legend} /> : null}
    </div>
  );
}

/**
 * Rahmen um ein Diagramm (Komponente 40): Titel, Werkzeuge, Ablesezeile, Zeichenfläche mit Höhe aus dem
 * Seitenverhältnis, Legende und Vollbild. Die Zeichnung bleibt beim Host (Render-Funktion mit gemessener Fläche und
 * `layout` je Stufe). Gemessen wird der eigene Container: kompakt (< 700 px) y-Beschriftung innen, jede zweite x-Marke,
 * keine zweite Achse, Ablesezeile statt Tooltip, Legende als Chips, Vollbild im Overlay-Dialog. Kein eigener Rahmen
 * (Grundregel 2): in ein `VeitPanel` setzen.
 */
export function VeitChartFrame({
  title,
  caption,
  headingLevel = 3,
  ariaLabel,
  tools,
  readout,
  legend,
  aspect,
  fullscreen = true,
  onExpand,
  period,
  locale,
  texts,
  className = '',
  children,
}: VeitChartFrameProps) {
  const t = { ...veitChartTextsFor(locale), ...texts };
  const rootRef = useRef<HTMLElement>(null);
  const stage = useVeitContainerStage(rootRef);
  const layout = resolveVeitChartLayout(stage);
  const widthRef = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(widthRef);
  const height = veitChartHeight(width, veitChartAspectFor(stage, aspect));
  const dialog = useManagedOverlayDialog();
  const titleId = useId();
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  useLandscapeWhileOpen(dialog.binding.open);

  const showExpand = onExpand != null || (fullscreen && stage === 'compact');
  const expandLabel = onExpand != null ? t.expand : t.fullscreen;
  const dialogTitle = title ?? ariaLabel ?? t.fullscreen;
  // Ohne Titel und Beschreibung keine eigene Zeile nur für den Knopf: ans Ende der Werkzeuge bzw. neben die Ablesezeile.
  const expandAt = veitChartExpandPlacement({
    expand: showExpand,
    head: title != null || caption != null,
    tools: tools != null || period != null,
    readout: readout != null,
  });
  const expandButton = showExpand ? (
    <VeitIconButton
      variant="ghost"
      size="sm"
      className="pointer-coarse:size-11"
      label={expandLabel}
      icon={<Maximize2 className="size-4" aria-hidden />}
      onClick={onExpand ?? dialog.show}
    />
  ) : null;

  return (
    <figure
      ref={rootRef}
      aria-labelledby={title != null ? titleId : undefined}
      aria-label={title == null ? ariaLabel : undefined}
      className={`m-0 flex min-w-0 flex-col gap-3 ${className}`.trim()}
    >
      {title != null || caption != null || expandAt === 'head' ? (
        <div className="flex min-w-0 items-start gap-2">
          <div className="min-w-0 flex-1">
            {title != null ? (
              <Heading id={titleId} className="m-0 text-base font-semibold text-foreground">
                {title}
              </Heading>
            ) : null}
            {caption != null ? <p className="m-0 mt-0.5 text-xs text-muted-foreground">{caption}</p> : null}
          </div>
          {expandAt === 'head' ? expandButton : null}
        </div>
      ) : null}
      <ToolsRow tools={tools} period={period} t={t} end={expandAt === 'tools' ? expandButton : undefined} />
      <Readout readout={readout} end={expandAt === 'readout' ? expandButton : undefined} />
      <div ref={widthRef} className="w-full min-w-0">
        <Plot
          height={height}
          period={period}
          render={(size) =>
            children({ ...size, compact: stage === 'compact', stage, fullscreen: false, layout })
          }
        />
      </div>
      {legend && legend.length > 0 ? <VeitLegendItems items={legend} look={layout.legend} /> : null}
      {onExpand == null && fullscreen ? (
        <VeitOverlayDialog
          binding={dialog.binding}
          title={dialogTitle}
          closeAriaLabel={t.close}
          size="lg"
          bodyScrollable={false}
        >
          {dialog.binding.open ? (
            <FullscreenBody tools={tools} readout={readout} legend={legend} period={period} t={t}>
              {children}
            </FullscreenBody>
          ) : null}
        </VeitOverlayDialog>
      ) : null}
    </figure>
  );
}
