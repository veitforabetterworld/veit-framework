import { ChevronDown } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { useVeitPopupDismiss, VeitPopup } from '@veit/react-dialog';
import { useVeitSwipe } from '@veit/react-dnd';

import { VeitCountBadge } from './VeitCountBadge.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { VeitSelect } from './VeitSelect.js';
import { useVeitContainerStage, useVeitContainerStageContext } from './useVeitContainerStage.js';
import { useVeitFit, useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { veitFitNeed, type VeitFitMeasurement } from './veitFit.js';
import { resolveVeitSegmentedLayout, resolveVeitTabBarOverflow, veitTabBarKeyTarget, veitTabBarNeighbors, veitTabId } from './veitTabBarLayout.js';
import { veitTabBarTextsFor, type VeitTabBarTexts } from './veitTabBarTexts.js';

export type VeitTabBarItem<T extends string = string> = {
  id: T;
  label: ReactNode;
  /** Vor dem Text, z. B. `<Users className="size-4" />`. */
  icon?: ReactNode;
  /** Zähler hinter dem Text (`VeitCountBadge`); 0 oder leer blendet ihn aus. */
  count?: number;
  /**
   * Eigenes Element hinter dem Text (z. B. `VeitStatusBadge`). Eine Zahl ist der frühere Zähler und wirkt wie
   * `count` (veraltet, eine Version lang).
   */
  badge?: ReactNode;
  /** Ziel für Routen-Reiter: als Link gerendert (Mittelklick, neuer Tab); siehe `onNavigate`. */
  href?: string;
  disabled?: boolean;
  /** Fehler in diesem Reiter (z. B. Pflichtfeld leer): roter Punkt mit Ansage. */
  invalid?: boolean;
};

export type VeitTabBarVariant = 'underline' | 'segmented';
export type VeitTabBarSize = 'sm' | 'md';
export type VeitTabBarOverflowMode = 'measure' | 'scroll';
export type VeitTabBarSemantics = 'tabs' | 'choice' | 'nav';

export type VeitTabBarProps<T extends string = string> = {
  value: T;
  items: readonly VeitTabBarItem<T>[];
  /** Auswahl eines Reiters (Klick, Pfeiltasten, „Mehr“). */
  onChange?: (value: T) => void;
  /**
   * Für Reiter mit `href`: Navigation ohne Seitenwechsel (z. B. `navigate` von React Router). Ohne Modifikatortaste
   * verhindert die Leiste dann den Seitenwechsel des Browsers und ruft `onNavigate(href, id)`.
   */
  onNavigate?: (href: string, id: T) => void;
  /** `underline` (Standard): Reiterleiste mit Linie; `segmented`: kompakte Gruppe für Ansichts-/Zeitraumwahl. */
  variant?: VeitTabBarVariant;
  size?: VeitTabBarSize;
  /** Nur `underline`: `measure` (Standard, Überlauf in „Mehr“) oder `scroll` (wischbare Zeile). */
  overflow?: VeitTabBarOverflowMode;
  /**
   * `tabs` (tablist, Standard bei `underline`), `choice` (radiogroup, Standard bei `segmented`), `nav` (Navigation
   * mit `aria-current`, für Routen-Reiter).
   */
  semantics?: VeitTabBarSemantics;
  /** Klebt oben im scrollenden Bereich. */
  sticky?: boolean;
  /** Reiter teilen die volle Breite gleichmäßig. */
  fullWidth?: boolean;
  /** Bei `semantics="tabs"`: Id des Reiterinhalts (`VeitTabPanel id`), verbindet Reiter und Inhalt für Screenreader. */
  panelId?: string;
  ariaLabel?: string;
  /** Sprache der eingebauten Texte (`de`, `en`, `de-DE` …). */
  locale?: string;
  texts?: Partial<VeitTabBarTexts>;
  className?: string;
};

type Item<T extends string> = VeitTabBarItem<T>;

type Shared<T extends string> = {
  value: T;
  items: readonly Item<T>[];
  variant: VeitTabBarVariant;
  size: VeitTabBarSize;
  semantics: VeitTabBarSemantics;
  fullWidth: boolean;
  panelId?: string;
  ariaLabel?: string;
  texts: VeitTabBarTexts;
  className: string;
  activate: (item: Item<T>, event?: MouseEvent) => void;
};

const SIZE: Record<VeitTabBarVariant, Record<VeitTabBarSize, string>> = {
  underline: { sm: 'px-2 py-1.5 text-xs', md: 'px-3 py-2.5 text-sm' },
  segmented: { sm: 'px-2.5 py-1 text-xs', md: 'px-3 py-1.5 text-sm' },
};

const ITEM_BASE =
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-medium no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 pointer-coarse:min-h-11';

function itemClass(variant: VeitTabBarVariant, size: VeitTabBarSize, active: boolean, fullWidth: boolean): string {
  const shape =
    variant === 'underline'
      ? `-mb-px rounded-t-md border-b-2 ${active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'}`
      : `rounded-md ${active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`;
  return `${ITEM_BASE} ${SIZE[variant][size]} ${shape}${fullWidth ? ' flex-1' : ''}`;
}

function rootClass(variant: VeitTabBarVariant, sticky: boolean, fullWidth: boolean, className: string): string {
  const line = variant === 'underline' ? ' items-end border-b border-border/60' : ' items-center';
  const stick = sticky ? ' sticky top-0 z-10 bg-background' : '';
  // Segmentiert (ohne `fullWidth`) so breit wie die Gruppe, höchstens wie der Platz: Mehrere Gruppen nebeneinander
  // (z. B. im `tools`-Platz von `VeitChartFrame` oder in `VeitFilterBar chips`) teilen sich die Zeile nach Bedarf.
  const width = variant === 'segmented' && !fullWidth ? 'w-fit max-w-full' : 'w-full';
  // contain-inline-size: Die Leiste nimmt die Breite ihres Platzes und meldet keine Inhaltsbreite nach außen; sonst
  // würde der Rahmen mit den sichtbaren Reitern wachsen und die Messung sich selbst bestätigen.
  return `relative flex ${width} min-w-0 gap-1 contain-inline-size${line}${stick}${className ? ` ${className}` : ''}`;
}

const SEGMENT_GROUP = 'inline-flex max-w-full items-center gap-0.5 rounded-lg bg-muted p-0.5';

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function itemCount(item: Item<string>): number | undefined {
  return item.count ?? (typeof item.badge === 'number' ? item.badge : undefined);
}

function ItemContent({ item }: { item: Item<string> }) {
  const count = itemCount(item);
  return (
    <>
      {item.icon != null ? (
        <span className="inline-flex shrink-0" aria-hidden>
          {item.icon}
        </span>
      ) : null}
      <span className="truncate">{item.label}</span>
      {count != null && count > 0 ? <VeitCountBadge count={count} size="tab" /> : null}
      {item.badge != null && typeof item.badge !== 'number' ? item.badge : null}
    </>
  );
}

/** Fehler im Reiter: hinter einem eigenen Element, falls es eins gibt. */
function InvalidMark({ badge, label }: { badge: ReactNode; label: string }) {
  return (
    <>
      {badge}
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-destructive" />
      <span className="sr-only">({label})</span>
    </>
  );
}

function listRole(semantics: VeitTabBarSemantics): 'tablist' | 'radiogroup' | undefined {
  return semantics === 'tabs' ? 'tablist' : semantics === 'choice' ? 'radiogroup' : undefined;
}

/** Ein Reiter als Knopf oder Link, mit Rolle und Zustand je `semantics`. `measuring`: Messkopie ohne Fokus. */
function TabItem<T extends string>({ item, shared, measuring = false }: { item: Item<T>; shared: Shared<T>; measuring?: boolean }) {
  const { value, variant, size, semantics, fullWidth, panelId, activate } = shared;
  const active = item.id === value;
  const roving = semantics !== 'nav';
  const className = itemClass(variant, size, active, fullWidth);
  const a11y = measuring
    ? { tabIndex: -1, className }
    : {
        role: semantics === 'tabs' ? 'tab' : semantics === 'choice' ? 'radio' : undefined,
        'aria-selected': semantics === 'tabs' ? active : undefined,
        'aria-checked': semantics === 'choice' ? active : undefined,
        'aria-current': semantics === 'nav' && active ? ('page' as const) : undefined,
        'aria-controls': semantics === 'tabs' && panelId ? panelId : undefined,
        id: semantics === 'tabs' && panelId ? veitTabId(panelId, item.id) : undefined,
        tabIndex: roving ? (active ? 0 : -1) : undefined,
        'data-veit-tab': item.id,
        className,
      };
  if (item.href && !item.disabled) {
    return (
      <a href={item.href} {...a11y} onClick={(event) => activate(item, event)}>
        <ItemContent item={item} />
      </a>
    );
  }
  return (
    <button type="button" {...a11y} disabled={item.disabled} onClick={(event) => activate(item, event)}>
      <ItemContent item={item} />
    </button>
  );
}

/** Pfeiltasten, Pos1, Ende in `tablist`/`radiogroup` (automatische Aktivierung) und Fokus auf den neuen Reiter. */
function useRovingKeys<T extends string>(shared: Shared<T>, listRef: RefObject<HTMLElement | null>) {
  const focusNext = useRef<T | null>(null);
  const { items, value, semantics, activate } = shared;

  useEffect(() => {
    const id = focusNext.current;
    if (id == null || id !== value) return;
    focusNext.current = null;
    const el = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-veit-tab]') ?? [])].find((node) => node.dataset.veitTab === id);
    el?.focus();
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (semantics === 'nav') return;
    const target = veitTabBarKeyTarget(items, value, event.key);
    if (target == null) return;
    event.preventDefault();
    const item = items.find((entry) => entry.id === target);
    if (item == null) return;
    focusNext.current = target;
    activate(item);
  };

  return { onKeyDown, requestFocus: (id: T) => (focusNext.current = id) };
}

/**
 * Reiterleiste. Misst ihren Platz (keine Breakpoints): `measure` zeigt alle Reiter in einer Zeile, solange sie passen,
 * sonst den aktiven und so viele wie passen plus „Mehr“ (Menü, auf kompaktem Container als Sheet); nie zweizeilig.
 * `scroll` macht eine wischbare Zeile mit Randschatten, der aktive Reiter wird eingescrollt. `segmented` ist eine
 * kompakte, inhaltsbreite Gruppe für Ansichts- und Zeitraumwahl: passt sie nicht, bleiben der aktive und von vorn so
 * viele Segmente wie passen mit „Mehr“ in der Gruppe (mindestens zwei), sonst wird sie zur Auswahlliste (`VeitSelect`).
 * Inhalt der Reiter in `VeitTabPanel`. Verhalten und Maße sind fest (docs/components/navigation.md).
 */
export function VeitTabBar<T extends string = string>({
  value,
  items: itemsProp,
  onChange,
  onNavigate,
  variant = 'underline',
  size = 'md',
  overflow = 'measure',
  semantics,
  sticky = false,
  fullWidth = false,
  panelId,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitTabBarProps<T>) {
  const t = { ...veitTabBarTextsFor(locale), ...texts };
  const invalidLabel = t.invalid;
  const items = useMemo(
    () => itemsProp.map((item) => (item.invalid ? { ...item, badge: <InvalidMark badge={item.badge} label={invalidLabel} /> } : item)),
    [itemsProp, invalidLabel],
  );
  const activate = (item: Item<T>, event?: MouseEvent) => {
    if (item.disabled) return;
    if (item.href && event && !isPlainClick(event)) return;
    if (item.href && onNavigate) {
      event?.preventDefault();
      onNavigate(item.href, item.id);
    }
    onChange?.(item.id);
  };
  const shared: Shared<T> = {
    value,
    items,
    variant,
    size,
    semantics: semantics ?? (variant === 'segmented' ? 'choice' : 'tabs'),
    fullWidth,
    panelId,
    ariaLabel,
    texts: t,
    className: rootClass(variant, sticky, fullWidth, className),
    activate,
  };
  if (variant === 'segmented') return <SegmentedBar shared={shared} />;
  if (overflow === 'scroll') return <ScrollBar shared={shared} />;
  return <MeasuredBar shared={shared} />;
}

/** Wurzel als `nav` (Navigation) oder `div`. */
function Root<T extends string>({
  shared,
  rootRef,
  natural,
  children,
}: {
  shared: Shared<T>;
  rootRef: RefObject<HTMLElement | null>;
  /**
   * Gemessene Breite ohne Überlauf (alle Reiter bzw. die ganze Gruppe): Wegen `contain-inline-size` ist das die Breite,
   * die die Leiste nach außen meldet; in einem Platz, der sich nach dem Inhalt richtet, wird sie so breit wie nötig.
   */
  natural?: number;
  children: ReactNode;
}) {
  // Vor der ersten Messung ohne Eindämmung, damit eine inhaltsbreite Leiste nicht kurz die Breite 0 meldet.
  const style = natural
    ? { containIntrinsicInlineSize: `${Math.ceil(natural)}px` }
    : shared.variant === 'segmented'
      ? { contain: 'none' as const }
      : undefined;
  if (shared.semantics === 'nav') {
    return (
      <nav ref={rootRef as RefObject<HTMLElement>} aria-label={shared.ariaLabel} className={shared.className} style={style}>
        {children}
      </nav>
    );
  }
  return (
    <div ref={rootRef as RefObject<HTMLDivElement>} className={shared.className} style={style}>
      {children}
    </div>
  );
}

/** Ergebnis der Messung: sichtbare Indizes als `"0,1,4"` (`null` = alle passen) und Breite aller Reiter. */
type MeasuredLevel = { visible: string | null; natural: number };

function MeasuredBar<T extends string>({ shared }: { shared: Shared<T> }) {
  const { items, value, semantics, fullWidth, texts } = shared;
  const activeIndex = items.findIndex((item) => item.id === value);
  const parts = useMemo(() => ['more', ...items.map((_, i) => `tab${i}`)], [items.length]);
  const resolve = (m: VeitFitMeasurement<string>): MeasuredLevel => {
    const tabs = items.map((_, i) => m.parts[`tab${i}`] ?? 0);
    const visible = resolveVeitTabBarOverflow({ tabs, more: m.parts.more ?? 0, gap: m.gap, available: m.available, active: activeIndex });
    return { visible: visible?.join(',') ?? null, natural: veitFitNeed(tabs, m.gap) };
  };
  const { level, rootRef, measure } = useVeitFit<string, MeasuredLevel>({
    parts,
    resolve,
    initial: { visible: null, natural: 0 },
    deps: [activeIndex, items.length],
  });
  const listRef = useRef<HTMLDivElement | null>(null);
  const { onKeyDown, requestFocus } = useRovingKeys(shared, listRef);

  const shown = new Set(
    level.visible == null ? items.map((_, i) => i) : level.visible.split(',').map(Number).filter((i) => i < items.length),
  );
  if (activeIndex >= 0) shown.add(activeIndex);
  const hidden = items.filter((_, i) => !shown.has(i));
  const allCounts = items.reduce((sum, item) => sum + (itemCount(item) ?? 0), 0);

  return (
    <Root shared={shared} rootRef={rootRef} natural={level.natural}>
      <VeitMeasureHost>
        {items.map((item, i) => (
          <div key={item.id} ref={measure(`tab${i}`)} className="flex w-max">
            <TabItem item={item} shared={{ ...shared, fullWidth: false }} measuring />
          </div>
        ))}
        <div ref={measure('more')} className="flex w-max">
          <MoreButton shared={shared} count={allCounts} tabbable={false} />
        </div>
      </VeitMeasureHost>
      <div
        ref={listRef}
        role={listRole(semantics)}
        aria-label={semantics === 'nav' ? undefined : shared.ariaLabel}
        className={`flex min-w-0 items-end gap-1 overflow-hidden${fullWidth ? ' flex-1' : ''}`}
        onKeyDown={onKeyDown}
      >
        {items.map((item, i) => (shown.has(i) ? <TabItem key={item.id} item={item} shared={shared} /> : null))}
      </div>
      {hidden.length > 0 ? <MoreMenu shared={shared} hidden={hidden} onPicked={requestFocus} label={texts.moreTitle} barRef={rootRef} /> : null}
    </Root>
  );
}

function MoreButton<T extends string>({
  shared,
  count,
  tabbable = true,
  open,
  menuId,
  buttonRef,
  onClick,
}: {
  shared: Shared<T>;
  count: number;
  tabbable?: boolean;
  open?: boolean;
  menuId?: string;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  onClick?: () => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={itemClass(shared.variant, shared.size, false, false)}
      tabIndex={tabbable ? undefined : -1}
      aria-haspopup={tabbable ? 'menu' : undefined}
      aria-expanded={tabbable ? Boolean(open) : undefined}
      aria-controls={open ? menuId : undefined}
      onClick={onClick}
    >
      <span>{shared.texts.more}</span>
      {count > 0 ? <VeitCountBadge count={count} size="tab" /> : null}
      <ChevronDown className="size-4 shrink-0" aria-hidden />
    </button>
  );
}

const MENU_ROW =
  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-foreground no-underline hover:bg-muted focus-visible:bg-muted focus-visible:outline-none pointer-coarse:min-h-11';

/**
 * „Mehr“ mit den übrigen Reitern: als Menü unter dem Knopf, auf kompaktem Container (`useVeitContainerStage`) als
 * Sheet. Nach der Auswahl wird der gewählte Reiter aktiv und damit sichtbar; der Fokus geht auf ihn.
 */
function MoreMenu<T extends string>({
  shared,
  hidden,
  onPicked,
  label,
  barRef,
}: {
  shared: Shared<T>;
  hidden: readonly Item<T>[];
  onPicked: (id: T) => void;
  label: string;
  /** Die ganze Leiste: ihre Breite entscheidet zwischen Menü und Sheet, wenn kein Rahmen die Stufe vorgibt. */
  barRef: RefObject<HTMLElement | null>;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pending = useRef<{ item: Item<T>; event?: MouseEvent } | null>(null);
  const menuId = useId();
  const inherited = useVeitContainerStageContext();
  const stage = useVeitContainerStage(inherited ? null : barRef);
  const asSheet = stage === 'compact';
  const count = hidden.reduce((sum, item) => sum + (itemCount(item) ?? 0), 0);

  const close = useCallback((focusButton: boolean) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }, []);

  const pick = (item: Item<T>, event?: MouseEvent) => {
    onPicked(item.id);
    shared.activate(item, event);
  };

  // Menü: Escape und Klick daneben schließen, Fokus auf den ersten Eintrag.
  useEffect(() => {
    if (!open || asSheet) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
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
    const rows = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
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

  return (
    <div ref={rootRef} className="relative flex shrink-0">
      <MoreButton shared={shared} count={count} open={open} menuId={menuId} buttonRef={buttonRef} onClick={() => setOpen(!open)} />
      {open && !asSheet ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="absolute top-full right-0 z-50 mt-1 flex max-h-96 w-64 max-w-screen flex-col gap-0.5 overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-foreground shadow-lg"
          onKeyDown={onMenuKey}
        >
          {hidden.map((item) =>
            item.href && !item.disabled ? (
              <a
                key={item.id}
                role="menuitem"
                tabIndex={-1}
                href={item.href}
                className={MENU_ROW}
                onClick={(event) => {
                  close(false);
                  pick(item, event);
                }}
              >
                <ItemContent item={item} />
              </a>
            ) : (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={item.disabled}
                className={MENU_ROW}
                onClick={() => {
                  close(false);
                  pick(item);
                }}
              >
                <ItemContent item={item} />
              </button>
            ),
          )}
        </div>
      ) : null}
      {asSheet ? (
        <VeitPopup
          open={open}
          onClose={() => {
            setOpen(false);
            // Erst nach dem Schließen (History-Eintrag des Sheets ist weg) auswählen, sonst stört die Navigation.
            const chosen = pending.current;
            pending.current = null;
            if (chosen) pick(chosen.item);
          }}
          title={label}
          size="sm"
        >
          <MoreSheetList hidden={hidden} onChoose={(item) => (pending.current = { item })} />
        </VeitPopup>
      ) : null}
    </div>
  );
}

function MoreSheetList<T extends string>({ hidden, onChoose }: { hidden: readonly Item<T>[]; onChoose: (item: Item<T>) => void }) {
  const dismiss = useVeitPopupDismiss();
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {hidden.map((item) => (
        <li key={item.id} className="flex">
          <button
            type="button"
            disabled={item.disabled}
            className={MENU_ROW}
            onClick={() => {
              onChoose(item);
              dismiss();
            }}
          >
            <ItemContent item={item} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function ScrollBar<T extends string>({ shared }: { shared: Shared<T> }) {
  const { items, value, semantics } = shared;
  const rootRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const { onKeyDown } = useRovingKeys(shared, listRef);
  const [edges, setEdges] = useState({ start: false, end: false });
  const first = useRef(true);

  const updateEdges = useCallback(() => {
    const el = listRef.current;
    if (el == null) return;
    const next = { start: el.scrollLeft > 1, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 };
    setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  }, []);

  useVeitIsomorphicLayoutEffect(() => {
    const el = listRef.current;
    if (el == null || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    updateEdges();
    return () => ro.disconnect();
  }, [updateEdges]);

  // Aktiven Reiter einscrollen (nur waagrecht, die Seite springt nicht).
  useVeitIsomorphicLayoutEffect(() => {
    const list = listRef.current;
    const el = [...(list?.querySelectorAll<HTMLElement>('[data-veit-tab]') ?? [])].find((node) => node.dataset.veitTab === value);
    if (list == null || el == null) return;
    const margin = el.offsetWidth / 2;
    const left = el.offsetLeft;
    const right = left + el.offsetWidth;
    let target: number | null = null;
    if (left < list.scrollLeft) target = left - margin;
    else if (right > list.scrollLeft + list.clientWidth) target = right - list.clientWidth + margin;
    if (target != null) {
      const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      list.scrollTo({ left: Math.max(0, target), behavior: first.current || reduce ? 'auto' : 'smooth' });
    }
    first.current = false;
  }, [value, items.length]);

  return (
    <Root shared={shared} rootRef={rootRef}>
      <div
        ref={listRef}
        role={listRole(semantics)}
        aria-label={semantics === 'nav' ? undefined : shared.ariaLabel}
        className={`veit-scroll relative flex min-w-0 flex-1 items-end gap-1 overflow-x-auto overscroll-x-contain`}
        onKeyDown={onKeyDown}
        onScroll={updateEdges}
      >
        {items.map((item) => (
          <TabItem key={item.id} item={item} shared={shared} />
        ))}
      </div>
      {edges.start ? <span className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-linear-to-r from-background to-transparent" aria-hidden /> : null}
      {edges.end ? <span className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-linear-to-l from-background to-transparent" aria-hidden /> : null}
    </Root>
  );
}

/** Ergebnis der Messung: Darstellung (sichtbare Indizes als `"0,3"` bei „Mehr“) und Breite der ganzen Gruppe. */
type SegmentedLevel = { mode: 'all' | 'more' | 'select'; visible: string; natural: number };

function SegmentedBar<T extends string>({ shared }: { shared: Shared<T> }) {
  const { items, value, semantics, fullWidth, ariaLabel, texts } = shared;
  const activeIndex = items.findIndex((item) => item.id === value);
  const parts = useMemo(() => ['group', 'more', ...items.map((_, i) => `seg${i}`)], [items.length]);
  const resolve = (m: VeitFitMeasurement<string>): SegmentedLevel => {
    const tabs = items.map((_, i) => m.parts[`seg${i}`] ?? 0);
    const layout = resolveVeitSegmentedLayout({
      tabs,
      more: m.parts.more ?? 0,
      group: m.parts.group ?? 0,
      available: m.available,
      active: activeIndex,
    });
    return { mode: layout.mode, visible: layout.mode === 'more' ? layout.visible.join(',') : '', natural: m.parts.group ?? 0 };
  };
  const { level, rootRef, measure } = useVeitFit<string, SegmentedLevel>({
    parts,
    resolve,
    initial: { mode: 'all', visible: '', natural: 0 },
    deps: [activeIndex, items.length],
  });
  const listRef = useRef<HTMLDivElement | null>(null);
  const { onKeyDown, requestFocus } = useRovingKeys(shared, listRef);
  const groupClass = `${SEGMENT_GROUP}${fullWidth ? ' flex w-full' : ''}`;
  const shown = new Set(level.mode === 'more' ? level.visible.split(',').map(Number) : items.map((_, i) => i));
  if (activeIndex >= 0) shown.add(activeIndex);
  const hidden = items.filter((_, i) => !shown.has(i));
  const allCounts = items.reduce((sum, item) => sum + (itemCount(item) ?? 0), 0);
  const measuring = { ...shared, fullWidth: false };

  return (
    <Root shared={shared} rootRef={rootRef} natural={level.natural}>
      <VeitMeasureHost>
        <div ref={measure('group')} className="flex w-max">
          <div className={SEGMENT_GROUP}>
            {items.map((item) => (
              <TabItem key={item.id} item={item} shared={measuring} measuring />
            ))}
          </div>
        </div>
        {items.map((item, i) => (
          <div key={item.id} ref={measure(`seg${i}`)} className="flex w-max">
            <TabItem item={item} shared={measuring} measuring />
          </div>
        ))}
        <div ref={measure('more')} className="flex w-max">
          <MoreButton shared={shared} count={allCounts} tabbable={false} />
        </div>
      </VeitMeasureHost>
      {level.mode === 'select' ? (
        <VeitSelect
          value={value}
          aria-label={ariaLabel}
          className="max-w-full"
          options={items.map((item) => ({
            value: item.id,
            disabled: item.disabled,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <ItemContent item={item} />
              </span>
            ),
          }))}
          onValueChange={(next) => {
            const item = items.find((entry) => entry.id === next);
            if (item) shared.activate(item);
          }}
        />
      ) : (
        <div className={groupClass}>
          <div
            ref={listRef}
            role={listRole(semantics)}
            aria-label={semantics === 'nav' ? undefined : ariaLabel}
            className={`flex min-w-0 items-center gap-0.5${fullWidth ? ' flex-1' : ''}`}
            onKeyDown={onKeyDown}
          >
            {items.map((item, i) => (shown.has(i) ? <TabItem key={item.id} item={item} shared={shared} /> : null))}
          </div>
          {hidden.length > 0 ? (
            <MoreMenu shared={shared} hidden={hidden} onPicked={requestFocus} label={texts.moreTitle} barRef={rootRef} />
          ) : null}
        </div>
      )}
    </Root>
  );
}

export type VeitTabPanelProps<T extends string = string> = {
  /** Gleiche Id wie `panelId` an der `VeitTabBar`. */
  id: string;
  /** Aktiver Reiter. */
  value: T;
  /** Dieselben Reiter wie an der Leiste (für das Wischen zum Nachbarn). */
  items?: readonly Pick<VeitTabBarItem<T>, 'id' | 'disabled'>[];
  /** Wechsel zum Nachbarn beim Wischen (wie `onChange` der Leiste). */
  onChange?: (value: T) => void;
  className?: string;
  children?: ReactNode;
};

/**
 * Wischen zwischen Reiterinhalten (Komponentenplan Nr. 47): `useVeitSwipe` aus `@veit/react-dnd` (Schwellen,
 * Richtungserkennung, Gummiband und Rückfederung fest im Framework). Nur mit `items` und `onChange` aktiv; dann
 * bekommt der Inhalt `bind`, sonst bleibt er unberührt.
 */
function useVeitTabPanelSwipe<T extends string>(
  ref: RefObject<HTMLElement | null>,
  items: VeitTabPanelProps<T>['items'],
  value: T,
  onChange: VeitTabPanelProps<T>['onChange'],
) {
  const enabled = Boolean(items && onChange);
  const { prev, next } = enabled && items ? veitTabBarNeighbors(items, value) : {};
  const { bind } = useVeitSwipe({
    ref,
    canPrev: prev != null,
    canNext: next != null,
    onPrev: () => {
      if (prev != null) onChange?.(prev);
    },
    onNext: () => {
      if (next != null) onChange?.(next);
    },
  });
  return enabled ? bind : undefined;
}

/** Inhalt des aktiven Reiters (`role="tabpanel"`), verbunden mit der Leiste über `id` = `panelId`. */
export function VeitTabPanel<T extends string = string>({ id, value, items, onChange, className = '', children }: VeitTabPanelProps<T>) {
  // Nur der Inhalt folgt dem Finger; ohne Wischen bekommt er keinen Ref (kein `touch-action`).
  const swipeRef = useRef<HTMLDivElement | null>(null);
  const swipe = useVeitTabPanelSwipe(swipeRef, items, value, onChange);
  const panelClass = `min-w-0 focus-visible:outline-none${swipe ? ' overflow-x-clip' : ''}${className ? ` ${className}` : ''}`;
  let content: ReactNode = children;
  if (swipe) {
    const { className: swipeClass, ...handlers } = swipe;
    content = (
      <div ref={swipeRef} {...handlers} className={`min-w-0 ${swipeClass}`}>
        {children}
      </div>
    );
  }
  return (
    <div id={id} role="tabpanel" aria-labelledby={veitTabId(id, value)} tabIndex={0} className={panelClass}>
      {content}
    </div>
  );
}
