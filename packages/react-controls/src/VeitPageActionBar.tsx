import { ArrowLeft } from 'lucide-react';
import { useRef, type ReactNode, type RefObject } from 'react';

import { useVeitFit, useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { veitPageActionBarNoticeInRow } from './veitCompact.js';
import {
  resolveVeitPageActionBarLayout,
  VEIT_PAGE_ACTION_BAR_PARTS,
  veitPageActionBarTextsFor,
  type VeitPageActionBarLayout,
  type VeitPageActionBarPart,
  type VeitPageActionBarTexts,
} from './veitFilterBarLayout.js';

/** Custom Property mit der Höhe der Leiste (an `<html>`), solange eine `VeitPageActionBar` eingehängt ist. */
export const VEIT_ACTION_BAR_HEIGHT_VAR = '--veit-action-bar-h';

export type VeitPageActionBarBack = {
  /** Standard: `texts.back`. */
  label?: string;
  onClick: () => void;
};

export type VeitPageActionBarProps = {
  /** Fehler über den Knöpfen (`role="alert"`). */
  error?: ReactNode;
  /**
   * Hinweis (z. B. „Ungespeicherte Änderungen“), wird vorgelesen. Steht links neben den Knöpfen (höchstens zwei
   * Zeilen), wenn dort mindestens 120 px frei sind, sonst darüber.
   */
  notice?: ReactNode;
  /** Zurück links; kompakt nur als Pfeil. */
  back?: VeitPageActionBarBack;
  /** Weitere Knöpfe vor `primary` (z. B. „Speichern“ neben „Weiter“). Passen sie nicht, stehen sie darüber. */
  secondary?: ReactNode;
  /** Hauptaktion rechts. */
  primary: ReactNode;
  /** `end` (Standard): rechts; `stretch`: auf kompaktem Container nimmt `primary` die ganze restliche Breite. */
  align?: 'stretch' | 'end';
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitPageActionBarTexts>;
  className?: string;
};

type Surface = 'page' | 'dialog';

const SURFACE: Record<Surface, string> = {
  page: 'sticky bottom-0 z-20 border-t border-glass-border bg-glass px-4 pt-3 pb-action-bar text-glass-foreground shadow-glass backdrop-blur-glass',
  dialog: 'border-t border-border pt-4',
};

/**
 * Aktionsleiste am unteren Rand einer Seite (Komponentenplan Nr. 14): klebt am unteren Rand des Scroll-Containers,
 * hält Abstand zum Home-Balken (`safe-area`), Glas-Optik. Ihre Höhe steht als `--veit-action-bar-h` an `<html>`
 * (Inset für `VeitDockPanel` und Inhalt, Tailwind `pb-action-bar-inset`). Kompakter Container (< 700 px): „Zurück“
 * nur als Pfeil, `align="stretch"` in voller Breite. Passen die Knöpfe nicht in eine Zeile, steht `secondary` darüber.
 */
export function VeitPageActionBar(props: VeitPageActionBarProps) {
  return <ActionBarFrame {...props} surface="page" />;
}

export type VeitDialogStickyActionsProps = {
  leading?: ReactNode;
  children: ReactNode;
  className?: string;
};

/**
 * **Veraltet** (Alias): Fußleiste im Dialog-Inhalt, jetzt dieselbe Leiste wie `VeitPageActionBar` ohne Kleben und
 * Glas. `leading` steht links, `children` rechts.
 */
export function VeitDialogStickyActions({ leading, children, className }: VeitDialogStickyActionsProps) {
  return <ActionBarFrame surface="dialog" leading={leading} primary={children} className={className} />;
}

const BACK_BUTTON = 'btn-secondary shrink-0 pointer-coarse:min-h-11';
const BACK_ICON_BUTTON = 'btn-secondary btn-icon-sm pointer-coarse:size-11';

function ActionBarFrame({
  error,
  notice,
  back,
  secondary,
  primary,
  align = 'end',
  ariaLabel,
  locale,
  texts,
  className = '',
  surface,
  leading,
}: VeitPageActionBarProps & { surface: Surface; leading?: ReactNode }) {
  const t = { ...veitPageActionBarTextsFor(locale), ...texts };
  const barRef = useRef<HTMLDivElement>(null);
  const { level, rootRef, measure } = useVeitFit<VeitPageActionBarPart, VeitPageActionBarLayout & { noticeFits: boolean }>({
    parts: VEIT_PAGE_ACTION_BAR_PARTS,
    resolve: (m) => {
      const layout = resolveVeitPageActionBarLayout(m);
      return { ...layout, noticeFits: veitPageActionBarNoticeInRow(m, layout, align === 'stretch' && layout.compact) };
    },
    initial: { compact: true, wrap: false, noticeFits: false },
  });
  useReportHeight(barRef, surface === 'page');

  const backLabel = back?.label ?? t.back;
  const hasSecondary = secondary != null && secondary !== false;
  const stretch = align === 'stretch' && level.compact;
  // Hinweis in der Knopfzeile statt in eigener Zeile darüber (spart eine Zeile in der klebenden Leiste).
  const noticeInRow = notice != null && notice !== false && !stretch && level.noticeFits;
  const noticeTone = surface === 'page' ? 'text-sm text-glass-muted-foreground' : 'text-sm text-muted-foreground';
  const backButton = (compact: boolean) =>
    back ? (
      compact ? (
        <button type="button" className={BACK_ICON_BUTTON} aria-label={backLabel} onClick={back.onClick}>
          <ArrowLeft className="size-4" aria-hidden />
        </button>
      ) : (
        <button type="button" className={BACK_BUTTON} onClick={back.onClick}>
          <ArrowLeft className="size-4" aria-hidden />
          {backLabel}
        </button>
      )
    ) : null;

  return (
    <div
      ref={barRef}
      role="group"
      aria-label={ariaLabel ?? t.bar}
      className={`flex min-w-0 flex-col gap-2 ${SURFACE[surface]} ${className}`.trim()}
    >
      <VeitMeasureHost>
        {back ? <div ref={measure('backLabeled')} className="w-max">{backButton(false)}</div> : null}
        {back ? <div ref={measure('backIcon')} className="w-max">{backButton(true)}</div> : null}
        {hasSecondary ? <div ref={measure('secondary')} className="flex w-max items-center gap-2">{secondary}</div> : null}
        <div ref={measure('primary')} className="flex w-max items-center gap-2">{primary}</div>
      </VeitMeasureHost>
      {error ? <div role="alert" className="text-sm text-destructive">{error}</div> : null}
      {notice && !noticeInRow ? <div aria-live="polite" className={noticeTone}>{notice}</div> : null}
      {hasSecondary && level.wrap ? (
        <div className={`flex flex-wrap items-center gap-2 ${stretch ? '*:flex-1' : 'justify-end'}`}>{secondary}</div>
      ) : null}
      <div ref={rootRef as RefObject<HTMLDivElement>} className="flex min-w-0 items-center gap-2">
        {leading != null && leading !== false ? <div className="flex shrink-0 items-center">{leading}</div> : null}
        {backButton(level.compact)}
        {stretch ? null : noticeInRow ? (
          <div aria-live="polite" className={`min-w-0 flex-1 line-clamp-2 ${noticeTone}`}>
            {notice}
          </div>
        ) : (
          <div className="flex-1" />
        )}
        {hasSecondary && !level.wrap ? <div className="flex shrink-0 items-center gap-2">{secondary}</div> : null}
        <div className={stretch ? 'flex min-w-0 flex-1 items-center gap-2 *:flex-1' : 'flex shrink-0 items-center gap-2'}>
          {primary}
        </div>
      </div>
    </div>
  );
}

/** Höhe der Leiste als Custom Property an `<html>` (für Insets anderer Bausteine), beim Aushängen entfernt. */
function useReportHeight(ref: RefObject<HTMLElement | null>, active: boolean) {
  useVeitIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!active || el == null || typeof document === 'undefined') return;
    const root = document.documentElement;
    const update = () => root.style.setProperty(VEIT_ACTION_BAR_HEIGHT_VAR, `${el.offsetHeight}px`);
    update();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty(VEIT_ACTION_BAR_HEIGHT_VAR);
    };
  }, [active]);
}
