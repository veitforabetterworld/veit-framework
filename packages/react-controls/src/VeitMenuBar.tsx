import { Menu, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import { VeitCountBadge } from './VeitCountBadge.js';
import { readInnerWidth, resolveVeitMenuBarCollapsed } from './veitHeaderBarLayout.js';
import { veitHeaderTextsFor, type VeitHeaderTexts } from './veitHeaderTexts.js';

/** Ein Eintrag der Menüleiste. Navigiert über `href` (mit `onNavigate` ohne Seitenwechsel) oder ruft `onSelect`. */
export type VeitMenuItem = {
  id: string;
  label: string;
  href?: string;
  /** Aktueller Bereich: hervorgehoben und `aria-current="page"`. */
  active?: boolean;
  icon?: ReactNode;
  /** Zähler hinter dem Text; 0 oder leer blendet ihn aus. */
  badge?: number;
  onSelect?: () => void;
};

export type VeitMenuNavigate = (href: string) => void;

const itemBase = 'inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium no-underline transition';
const itemActive = 'bg-primary/10 text-primary';
const itemIdle = 'text-muted-foreground hover:bg-muted hover:text-foreground';

function itemClass(active: boolean, orientation: 'row' | 'column'): string {
  const shape = orientation === 'row' ? 'rounded-full px-3 py-1.5' : 'w-full justify-start rounded-lg px-3 py-2';
  return `${itemBase} ${shape} ${active ? itemActive : itemIdle}`;
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Die Einträge als Liste, waagrecht in der Leiste oder senkrecht im Hamburger. */
export function VeitMenuItems({
  items,
  orientation,
  onNavigate,
  onAfterSelect,
  tabbable = true,
}: {
  items: readonly VeitMenuItem[];
  orientation: 'row' | 'column';
  onNavigate?: VeitMenuNavigate;
  onAfterSelect?: () => void;
  /** `false` für Messkopien. */
  tabbable?: boolean;
}) {
  return (
    <ul className={orientation === 'row' ? 'm-0 flex list-none flex-nowrap items-center gap-1 p-0' : 'm-0 flex list-none flex-col gap-1 p-0'}>
      {items.map((item) => {
        const content = (
          <>
            {item.icon}
            <span className="truncate">{item.label}</span>
            {item.badge != null && item.badge > 0 ? <VeitCountBadge count={item.badge} size="tab" /> : null}
          </>
        );
        const className = itemClass(Boolean(item.active), orientation);
        const select = (event: MouseEvent) => {
          if (item.href && onNavigate && isPlainClick(event)) {
            event.preventDefault();
            onNavigate(item.href);
          }
          item.onSelect?.();
          onAfterSelect?.();
        };
        return (
          <li key={item.id} className={orientation === 'column' ? 'flex' : undefined}>
            {item.href ? (
              <a
                href={item.href}
                className={className}
                aria-current={item.active ? 'page' : undefined}
                tabIndex={tabbable ? undefined : -1}
                onClick={select}
              >
                {content}
              </a>
            ) : (
              <button
                type="button"
                className={className}
                aria-current={item.active ? 'page' : undefined}
                tabIndex={tabbable ? undefined : -1}
                onClick={select}
              >
                {content}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Hamburger-Knopf mit aufklappender Fläche; schließt bei Escape, Klick daneben und Auswahl. Die Fläche hängt am
 * nächsten positionierten Vorfahren (die Leiste ist `relative`).
 */
export function VeitMenuBurger({
  open,
  onOpenChange,
  texts,
  panelId,
  children,
  align = 'end',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  texts: VeitHeaderTexts;
  panelId: string;
  children: ReactNode;
  /** Fläche rechtsbündig (`end`) oder linksbündig (`start`) am Knopf. */
  align?: 'start' | 'end';
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  useDismiss(open, rootRef, buttonRef, () => onOpenChange(false));
  const label = open ? texts.menuClose : texts.menuOpen;
  return (
    <div ref={rootRef} className="shrink-0">
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-secondary btn-icon-sm"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpenChange(!open)}
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open ? (
        // An der Leiste verankert (nächster positionierter Vorfahr), damit die Fläche auch sehr schmal im Bild bleibt.
        <div className={`pointer-events-none absolute inset-x-2 top-full z-50 mt-1 flex ${align === 'end' ? 'justify-end' : 'justify-start'}`}>
          <div
            id={panelId}
            className="pointer-events-auto flex max-h-96 w-72 max-w-full flex-col gap-1 overflow-y-auto rounded-xl border border-border bg-card p-2 text-foreground shadow-lg"
          >
            {children}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function useDismiss(
  open: boolean,
  rootRef: RefObject<HTMLElement | null>,
  buttonRef: RefObject<HTMLButtonElement | null>,
  close: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      buttonRef.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open, rootRef, buttonRef, close]);
}

/** Unsichtbare Messfläche außerhalb des Layouts; Inhalt in voller Breite (`w-max`). */
export function VeitMeasureHost({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none invisible fixed top-0 left-0 -z-10 size-0 overflow-hidden" aria-hidden inert>
      {children}
    </div>
  );
}

export type VeitMenuBarProps = {
  items: readonly VeitMenuItem[];
  /** Für Navigation ohne Seitenwechsel, z. B. `useVeitMenuNav` aus `@veit/react-navigation`. */
  onNavigate?: VeitMenuNavigate;
  /** Sprache der eingebauten Texte (`de`, `en`, `de-DE` …). */
  locale?: string;
  texts?: Partial<VeitHeaderTexts>;
  /** aria-label der Navigation; Standard aus den Texten. */
  ariaLabel?: string;
  className?: string;
};

/**
 * Menüleiste: zeigt die Einträge in einer Zeile, solange sie in den verfügbaren Platz passen, sonst einen Hamburger.
 * Gemessen wird die echte Breite der Einträge (ResizeObserver), keine Breakpoints. Innerhalb von `VeitHeaderBar`
 * nicht selbst einsetzen, dort das Prop `menu` nutzen (ein gemeinsamer Hamburger für Menü und Aktionen).
 */
export function VeitMenuBar({ items, onNavigate, locale, texts, ariaLabel, className = '' }: VeitMenuBarProps) {
  const t = { ...veitHeaderTextsFor(locale), ...texts };
  const rootRef = useRef<HTMLElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const panelId = useId();

  useLayoutEffect(() => {
    const root = rootRef.current;
    const measure = measureRef.current;
    if (root == null || measure == null || typeof ResizeObserver === 'undefined') return;
    const update = () => setCollapsed(resolveVeitMenuBarCollapsed(measure.offsetWidth, readInnerWidth(root)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(root);
    ro.observe(measure);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!collapsed) setOpen(false);
  }, [collapsed]);

  return (
    <nav ref={rootRef} aria-label={ariaLabel ?? t.navigation} className={`relative flex min-w-0 flex-1 items-center ${className}`.trim()}>
      <VeitMeasureHost>
        <div ref={measureRef} className="w-max">
          <VeitMenuItems items={items} orientation="row" tabbable={false} />
        </div>
      </VeitMeasureHost>
      {collapsed ? (
        <VeitMenuBurger open={open} onOpenChange={setOpen} texts={t} panelId={panelId} align="start">
          <VeitMenuItems items={items} orientation="column" onNavigate={onNavigate} onAfterSelect={close} />
        </VeitMenuBurger>
      ) : (
        <VeitMenuItems items={items} orientation="row" onNavigate={onNavigate} />
      )}
    </nav>
  );
}
