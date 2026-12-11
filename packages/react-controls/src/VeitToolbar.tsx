import { Check, MoreHorizontal } from 'lucide-react';
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { useVeitDialogDismiss, VeitEntityDialog } from '@veit/react-dialog';

import { VeitMeasureHost } from './VeitMeasureHost.js';
import { useVeitContainerStage, useVeitContainerStageContext } from './useVeitContainerStage.js';
import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { readRowGap, sameVeitFit } from './veitFit.js';
import {
  resolveVeitToolbarLayout,
  veitToolbarGroupBreaks,
  veitToolbarKeyTarget,
  veitToolbarNaturalSize,
  type VeitToolbarAxisSizes,
  type VeitToolbarOrientation,
} from './veitToolbarLayout.js';
import { veitToolbarTextsFor, type VeitToolbarTexts } from './veitToolbarTexts.js';

export type VeitToolbarItem = {
  id: string;
  /** Sinnbild, z. B. `<Undo2 />` (Größe setzt die Leiste: 20 px). */
  icon: ReactNode;
  /** Name des Werkzeugs: aria-label, Tooltip und Text im Menü „Mehr“. */
  label: string;
  /** Werkzeuge mit gleicher Gruppe stehen zusammen, zwischen Gruppen ein Trenner (Items gruppiert übergeben). */
  group?: string;
  /** Umschalter: `true`/`false` macht den Knopf zum Schalter (`aria-pressed`), hervorgehoben, wenn an. */
  pressed?: boolean;
  disabled?: boolean;
  /** Höher bleibt länger sichtbar, wenn der Platz nicht reicht (Standard 0). */
  priority?: number;
  onClick: () => void;
};

/** Platz als schwebende Leiste über einer Fläche: oben Mitte, unten Mitte oder links (senkrecht). */
export type VeitToolbarPosition = 'top' | 'bottom' | 'start';

export type VeitToolbarProps = {
  items: readonly VeitToolbarItem[];
  /** Glas-Optik für Leisten über Bühne oder Karte (`--glass`); ohne `floating` eine flache Leiste im Fluss. */
  floating?: boolean;
  /**
   * Nur mit `floating`: legt die Leiste über die nächste positionierte Fläche (`relative`), mit Randabstand und
   * sicherer Zone. Ohne `position` steht sie im Fluss (z. B. im Overlay-Platz von `VeitStage`).
   */
  position?: VeitToolbarPosition;
  /** Standard: `vertical` bei `position="start"`, sonst `horizontal`. Senkrecht nur, wenn die Fläche hoch genug ist. */
  orientation?: VeitToolbarOrientation;
  /** Name der Leiste für Screenreader (`role="toolbar"`), z. B. „Bauplan-Werkzeuge“. */
  ariaLabel: string;
  /** Sprache der eingebauten Texte (`de`, `en`, `de-DE` …). */
  locale?: string;
  texts?: Partial<VeitToolbarTexts>;
  className?: string;
};

const MORE_ID = '\u0000more';

const TOOL =
  'inline-flex size-overlay-target shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-expanded:bg-muted pointer-coarse:size-overlay-target-coarse';
const ICON = 'inline-flex shrink-0 *:size-5';

function pillClass(floating: boolean, vertical: boolean): string {
  const look = floating
    ? 'border border-glass-border bg-glass text-glass-foreground shadow-glass backdrop-blur-glass'
    : 'border border-transparent text-foreground';
  return `pointer-events-auto relative flex w-max shrink-0 items-center gap-0.5 rounded-xl p-1 ${vertical ? 'flex-col' : 'flex-row'} ${look}`;
}

function separatorClass(floating: boolean, vertical: boolean): string {
  const color = floating ? 'bg-glass-border' : 'bg-border';
  return `${vertical ? 'mx-1.5 my-0.5 h-px' : 'mx-0.5 my-1.5 w-px'} shrink-0 self-stretch ${color}`;
}

/** Wurzel: als Overlay die ganze Fläche (ohne Klicks), die Leiste darin ausgerichtet; im Fluss eine volle Zeile/Spalte. */
function rootClass(position: VeitToolbarPosition | undefined, requested: VeitToolbarOrientation, orientation: VeitToolbarOrientation, className: string): string {
  let base: string;
  if (position != null) {
    const align =
      position === 'bottom' ? 'items-end justify-center'
      : position === 'start' ? (orientation === 'vertical' ? 'items-center justify-start' : 'items-start justify-start')
      : 'items-start justify-center';
    base = `pointer-events-none absolute top-overlay-safe-top right-overlay-safe-end bottom-overlay-safe-bottom left-overlay-safe-start z-20 flex ${align}`;
  } else if (requested === 'vertical') {
    base = 'relative flex h-full min-h-0 w-max flex-col';
  } else {
    // contain-inline-size: Die Zeile nimmt die Breite ihres Platzes und meldet nur die gemessene Breite aller Werkzeuge
    // nach außen (sonst bestätigt sich die Messung selbst).
    base = 'relative flex w-full min-w-0 contain-inline-size';
  }
  return className ? `${base} ${className}` : base;
}

type Measured = { orientation: VeitToolbarOrientation; visible: string | null; natural: number };

const PARTS = ['tool', 'more', 'sepH', 'sepV', 'chrome'] as const;
type Part = (typeof PARTS)[number];

/** Passt-Messung in beiden Achsen (`useVeitFit` misst nur Breiten): Platz der Wurzel und Messkopien. */
function useToolbarFit(
  items: readonly VeitToolbarItem[],
  requested: VeitToolbarOrientation,
  fixedOrientation: boolean,
): { level: Measured; rootRef: RefObject<HTMLDivElement | null>; measure: (part: Part) => (el: HTMLElement | null) => void } {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const elements = useRef(new Map<Part, HTMLElement>());
  const callbacks = useRef(new Map<Part, (el: HTMLElement | null) => void>());
  const observer = useRef<ResizeObserver | null>(null);
  const latest = useRef({ items, requested, fixedOrientation });
  latest.current = { items, requested, fixedOrientation };
  const [level, setLevel] = useState<Measured>({ orientation: requested, visible: null, natural: 0 });

  const update = useCallback(() => {
    const root = rootRef.current;
    const tool = elements.current.get('tool');
    const chromeEl = elements.current.get('chrome');
    if (root == null || tool == null || chromeEl == null) return;
    const { items: list, requested: wanted, fixedOrientation: fixed } = latest.current;
    const style = getComputedStyle(root);
    const width = root.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0);
    const height = root.clientHeight - (Number.parseFloat(style.paddingTop) || 0) - (Number.parseFloat(style.paddingBottom) || 0);
    const more = elements.current.get('more');
    const horizontal: VeitToolbarAxisSizes = {
      tool: tool.offsetWidth,
      more: more?.offsetWidth ?? tool.offsetWidth,
      separator: elements.current.get('sepH')?.offsetWidth ?? 0,
    };
    const vertical: VeitToolbarAxisSizes = {
      tool: tool.offsetHeight,
      more: more?.offsetHeight ?? tool.offsetHeight,
      separator: elements.current.get('sepV')?.offsetHeight ?? 0,
    };
    const chrome = chromeEl.offsetWidth;
    const gap = readRowGap(chromeEl);
    const layout = resolveVeitToolbarLayout({ items: list, requested: wanted, fixed, box: { width, height }, chrome, gap, horizontal, vertical });
    const next: Measured = {
      orientation: layout.orientation,
      visible: layout.visible?.join(',') ?? null,
      natural: veitToolbarNaturalSize(list, horizontal, gap, chrome),
    };
    setLevel((prev) => (sameVeitFit(prev, next) ? prev : next));
  }, []);

  const measure = useCallback(
    (part: Part) => {
      let callback = callbacks.current.get(part);
      if (callback == null) {
        callback = (el: HTMLElement | null) => {
          const prev = elements.current.get(part);
          if (prev === el) return;
          if (prev != null) observer.current?.unobserve(prev);
          if (el != null) {
            elements.current.set(part, el);
            observer.current?.observe(el);
          } else {
            elements.current.delete(part);
          }
        };
        callbacks.current.set(part, callback);
      }
      return callback;
    },
    [],
  );

  useVeitIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (root == null || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => update());
    observer.current = ro;
    ro.observe(root);
    for (const el of elements.current.values()) ro.observe(el);
    update();
    return () => {
      ro.disconnect();
      observer.current = null;
    };
  }, [update]);

  const signature = items.map((item) => `${item.id}:${item.group ?? ''}:${item.priority ?? 0}:${item.pressed === true}`).join('|');
  useVeitIsomorphicLayoutEffect(() => {
    if (observer.current != null) update();
  }, [signature, requested, fixedOrientation, update]);

  return { level, rootRef, measure };
}

/**
 * Werkzeugleiste aus Icon-Knöpfen (`role="toolbar"`, Komponentenplan Nr. 13, ersetzt `VeitFloatingToolbar`). Misst
 * ihren Platz (keine Breakpoints): Alle Werkzeuge in einer Reihe, solange sie passen, sonst so viele nach `priority`
 * wie neben „Mehr“ passen; der Rest steht im Menü (auf kompaktem Container als Sheet). Umschalter mit `pressed`,
 * Gruppen mit Trennern. Knöpfe 36 px, bei Touch 44 px. `floating` mit `position` legt sie im Glas-Stil über eine
 * Fläche. Verhalten und Maße sind fest (docs/components/werkzeuge.md).
 */
export function VeitToolbar({
  items,
  floating = false,
  position,
  orientation: orientationProp,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitToolbarProps) {
  const t = { ...veitToolbarTextsFor(locale), ...texts };
  const overlay = floating ? position : undefined;
  const requested: VeitToolbarOrientation = orientationProp ?? (overlay === 'start' ? 'vertical' : 'horizontal');
  const { level, rootRef, measure } = useToolbarFit(items, requested, overlay == null);
  const vertical = level.orientation === 'vertical';

  const shown = useMemo(() => {
    if (level.visible == null) return new Set(items.map((_, i) => i));
    return new Set(level.visible.split(',').filter(Boolean).map(Number).filter((i) => i < items.length));
  }, [level.visible, items]);
  const hidden = items.filter((_, i) => !shown.has(i));

  const targets = [...items.filter((item, i) => shown.has(i) && !item.disabled).map((item) => item.id), ...(hidden.length > 0 ? [MORE_ID] : [])];
  const [focusId, setFocusId] = useState<string | null>(null);
  const tabStop = focusId != null && targets.includes(focusId) ? focusId : (targets[0] ?? null);
  const pillRef = useRef<HTMLDivElement | null>(null);

  const onKeyDown = (event: KeyboardEvent) => {
    // Nur auf den Knöpfen der Leiste (Tasten aus Menü oder Sheet kommen über das Portal auch hier an).
    if (!(event.target instanceof HTMLElement) || event.target.dataset.veitTool == null) return;
    const target = veitToolbarKeyTarget(targets, tabStop, event.key, level.orientation);
    if (target == null) return;
    event.preventDefault();
    setFocusId(target);
    [...(pillRef.current?.querySelectorAll<HTMLElement>('[data-veit-tool]') ?? [])].find((el) => el.dataset.veitTool === target)?.focus();
  };

  const natural = overlay == null && requested === 'horizontal' && level.natural > 0 ? { containIntrinsicInlineSize: `${Math.ceil(level.natural)}px` } : undefined;

  let previousGroup: string | null = null;
  return (
    <div ref={rootRef} className={rootClass(overlay, requested, level.orientation, className)} style={natural}>
      <VeitMeasureHost>
        <div className="flex w-max">
          <div ref={measure('tool')} className={TOOL}>
            <span className={ICON} />
          </div>
        </div>
        <div className="flex w-max">
          <div ref={measure('more')} className={TOOL} />
        </div>
        <div ref={measure('sepH')} className="flex h-6 w-max">
          <span className={separatorClass(floating, false)} />
        </div>
        <div ref={measure('sepV')} className="flex h-max w-6 flex-col">
          <span className={separatorClass(floating, true)} />
        </div>
        <div ref={measure('chrome')} className={pillClass(floating, false)} />
      </VeitMeasureHost>
      <div
        ref={pillRef}
        role="toolbar"
        aria-label={ariaLabel}
        aria-orientation={level.orientation}
        className={pillClass(floating, vertical)}
        onKeyDown={onKeyDown}
      >
        {items.map((item, i) => {
          if (!shown.has(i)) return null;
          const group = item.group ?? '';
          const separator = previousGroup != null && previousGroup !== group;
          previousGroup = group;
          return (
            <Fragment key={item.id}>
              {separator ? <span role="separator" aria-orientation={vertical ? 'horizontal' : 'vertical'} className={separatorClass(floating, vertical)} /> : null}
              <button
                type="button"
                className={TOOL}
                data-veit-tool={item.id}
                tabIndex={item.id === tabStop ? 0 : -1}
                aria-label={item.label}
                title={item.label}
                aria-pressed={item.pressed}
                disabled={item.disabled}
                onFocus={() => setFocusId(item.id)}
                onClick={item.onClick}
              >
                <span className={ICON} aria-hidden>
                  {item.icon}
                </span>
              </button>
            </Fragment>
          );
        })}
        {hidden.length > 0 ? (
          <ToolbarMore
            hidden={hidden}
            breaks={veitToolbarGroupBreaks(hidden)}
            texts={t}
            vertical={vertical}
            above={overlay === 'bottom'}
            tabbable={tabStop === MORE_ID}
            onFocus={() => setFocusId(MORE_ID)}
            barRef={rootRef}
          />
        ) : null}
      </div>
    </div>
  );
}

const MENU_ROW =
  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 pointer-coarse:min-h-11';

function MenuRowContent({ item }: { item: VeitToolbarItem }) {
  return (
    <>
      <span className={`${ICON} text-muted-foreground`} aria-hidden>
        {item.icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.pressed ? <Check className="size-4 shrink-0 text-primary" aria-hidden /> : null}
    </>
  );
}

/**
 * „Mehr“ mit den übrigen Werkzeugen: Menü am Knopf (unter, über oder neben der Leiste), auf kompaktem Container
 * (`useVeitContainerStage`) als Sheet. Umschalter erscheinen als `menuitemcheckbox`. Gruppen bleiben getrennt.
 */
function ToolbarMore({
  hidden,
  breaks,
  texts,
  vertical,
  above,
  tabbable,
  onFocus,
  barRef,
}: {
  hidden: readonly VeitToolbarItem[];
  breaks: readonly boolean[];
  texts: VeitToolbarTexts;
  vertical: boolean;
  above: boolean;
  tabbable: boolean;
  onFocus: () => void;
  barRef: RefObject<HTMLElement | null>;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pending = useRef<VeitToolbarItem | null>(null);
  const menuId = useId();
  const inherited = useVeitContainerStageContext();
  const stage = useVeitContainerStage(inherited ? null : barRef);
  const asSheet = stage === 'compact';

  const close = useCallback((focusButton: boolean) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open || asSheet) return;
    menuRef.current?.querySelector<HTMLElement>('[data-veit-menu-row]')?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open, asSheet, close]);

  const onMenuKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    const rows = [...(menuRef.current?.querySelectorAll<HTMLElement>('[data-veit-menu-row]:not(:disabled)') ?? [])];
    const index = rows.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'ArrowDown' ? (index + 1) % rows.length
      : event.key === 'ArrowUp' ? (index - 1 + rows.length) % rows.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? rows.length - 1
      : -1;
    if (next < 0) return;
    event.preventDefault();
    rows[next]?.focus();
  };

  const place = vertical ? 'left-full bottom-0 ml-2' : above ? 'bottom-full right-0 mb-2' : 'top-full right-0 mt-2';

  return (
    <div ref={rootRef} className="relative flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        className={TOOL}
        data-veit-tool={MORE_ID}
        tabIndex={tabbable ? 0 : -1}
        aria-label={texts.more}
        title={texts.more}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open && !asSheet ? menuId : undefined}
        onFocus={onFocus}
        onClick={() => setOpen(!open)}
      >
        <span className={ICON} aria-hidden>
          <MoreHorizontal />
        </span>
      </button>
      {open && !asSheet ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={texts.moreTitle}
          className={`absolute ${place} z-50 flex max-h-96 w-64 max-w-screen flex-col gap-0.5 overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-foreground shadow-lg`}
          onKeyDown={onMenuKey}
        >
          {hidden.map((item, i) => (
            <Fragment key={item.id}>
              {breaks[i] ? <div role="separator" className="mx-2 my-1 h-px shrink-0 bg-border" /> : null}
              <button
                type="button"
                role={item.pressed != null ? 'menuitemcheckbox' : 'menuitem'}
                aria-checked={item.pressed}
                tabIndex={-1}
                data-veit-menu-row=""
                disabled={item.disabled}
                className={MENU_ROW}
                onClick={() => {
                  close(true);
                  item.onClick();
                }}
              >
                <MenuRowContent item={item} />
              </button>
            </Fragment>
          ))}
        </div>
      ) : null}
      {asSheet ? (
        <VeitEntityDialog
          open={open}
          historyMode="overlay"
          variant="responsive"
          size="sm"
          title={texts.moreTitle}
          closeAriaLabel={texts.close}
          unsavedChangesConfirm={null}
          bodyScrollable
          onClose={() => {
            setOpen(false);
            // Erst nach dem Schließen (History-Eintrag des Sheets ist weg) auslösen, sonst stört eine Navigation.
            const chosen = pending.current;
            pending.current = null;
            chosen?.onClick();
          }}
        >
          <ToolbarSheetList hidden={hidden} breaks={breaks} onChoose={(item) => (pending.current = item)} />
        </VeitEntityDialog>
      ) : null}
    </div>
  );
}

function ToolbarSheetList({
  hidden,
  breaks,
  onChoose,
}: {
  hidden: readonly VeitToolbarItem[];
  breaks: readonly boolean[];
  onChoose: (item: VeitToolbarItem) => void;
}) {
  const dismiss = useVeitDialogDismiss();
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {hidden.map((item, i) => (
        <li key={item.id} className="flex flex-col">
          {breaks[i] ? <span role="separator" className="mx-2 my-1 h-px bg-border" /> : null}
          <button
            type="button"
            aria-pressed={item.pressed}
            disabled={item.disabled}
            className={MENU_ROW}
            onClick={() => {
              onChoose(item);
              dismiss();
            }}
          >
            <MenuRowContent item={item} />
          </button>
        </li>
      ))}
    </ul>
  );
}
