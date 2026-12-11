import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

import { Slot } from '@radix-ui/react-slot';

import type { VeitButtonVariant } from './VeitButton.js';
import { VeitInlineActionLayoutProvider, useVeitInlineActionLayout } from './VeitInlineActionLayoutContext.js';
import { VeitInlineActionMenuProvider, useVeitInlineActionMenu } from './VeitInlineActionMenuContext.js';
import { VeitMeasureHost, VeitMenuBurger, VeitMenuItems, type VeitMenuItem, type VeitMenuNavigate } from './VeitMenuBar.js';
import {
  readInnerWidth,
  readRowGap,
  resolveVeitHeaderBarLevel,
  resolveVeitHeaderBarRoomy,
  type VeitHeaderBarLevel,
} from './veitHeaderBarLayout.js';
import { veitHeaderTextsFor, type VeitHeaderTexts } from './veitHeaderTexts.js';

type VeitHeaderBarContextValue = {
  /** Wenig Platz: nur Logo, Aktionen nur als Icon. */
  compact: boolean;
  /** Reichlich Platz: auch Zusätze wie die Tagline. */
  roomy: boolean;
};

const VeitHeaderBarContext = createContext<VeitHeaderBarContextValue>({ compact: false, roomy: false });

/** Lesen, ob die Kopfzeile gerade verdichtet ist (z. B. für eigene Brand-Inhalte). */
export function useVeitHeaderBar(): VeitHeaderBarContextValue {
  return useContext(VeitHeaderBarContext);
}

export type VeitHeaderBarProps = {
  /** Branding des Projekts, meist `<VeitHeaderBrand …/>` in einem Link zur Startseite. */
  brand?: ReactNode;
  /** Hauptmenü; wandert in den Hamburger, sobald es nicht mehr passt. */
  menu?: readonly VeitMenuItem[];
  /** Für das Menü: Navigation ohne Seitenwechsel (`useVeitMenuNav` aus `@veit/react-navigation`). */
  onNavigate?: VeitMenuNavigate;
  /** Zwischen Menü und Aktionen, wächst mit (z. B. Suchfeld). Mindestbreite über `centerClassName`. */
  center?: ReactNode;
  /** Standard `min-w-40` (Mindestbreite des Mittelbereichs). */
  centerClassName?: string;
  /**
   * Aktionen rechts (Theme, Sprache, Konto, Anmelden/Abmelden …). Bei wenig Platz nur Icons, bei sehr wenig Platz im
   * Hamburger. `VeitHeaderAction`, `VeitThemeSwitch` und `VeitLocaleSwitch` passen sich selbst an.
   */
  actions?: ReactNode;
  /** Aktionen, die immer in der Leiste bleiben (z. B. Plus-Knopf); bei wenig Platz nur Icon. */
  pinned?: ReactNode;
  /** `app`: Kopf der Seite mit Fläche und Linie; `panel`: Kopf einer Karte/eines Widgets ohne eigene Fläche. */
  variant?: 'app' | 'panel';
  /**
   * Ersetzt Fläche, Linie und Ebene der Variante (Standard bei `app`: `z-40 border-b border-border bg-card`), z. B. für
   * eine klebende, halbtransparente Leiste. Abstände und Layout bleiben. Für Zusätze ohne Ersatz `className`.
   */
  surfaceClassName?: string;
  /** Sprache der eingebauten Texte (`de`, `en`, `de-DE` …). */
  locale?: string;
  texts?: Partial<VeitHeaderTexts>;
  /** aria-label des Menüs; Standard aus den Texten. */
  menuAriaLabel?: string;
  className?: string;
};

const LAYOUT = { app: 'relative px-3 py-2', panel: 'relative px-2 py-1' } as const;
const SURFACE = { app: 'z-40 border-b border-border bg-card', panel: '' } as const;

type Measured = {
  brandRoomy: HTMLDivElement | null;
  brandFull: HTMLDivElement | null;
  brandCompact: HTMLDivElement | null;
  menu: HTMLDivElement | null;
  actionsLabeled: HTMLDivElement | null;
  actionsIcon: HTMLDivElement | null;
  pinnedLabeled: HTMLDivElement | null;
  pinnedIcon: HTMLDivElement | null;
  burger: HTMLDivElement | null;
};

function width(el: HTMLElement | null): number {
  return el != null && el.childNodes.length > 0 ? el.offsetWidth : 0;
}

/**
 * Die eine Kopfzeile aller Apps: Branding links, Menü, optional ein Mittelbereich, Aktionen rechts. Passt sich der
 * echten Inhaltsbreite an (ResizeObserver, keine Breakpoints): erst wandert das Menü in den Hamburger, dann bleiben
 * nur Logo und Icons, zuletzt kommen auch die Aktionen in den Hamburger. Farben kommen aus dem Theme des Projekts.
 */
export function VeitHeaderBar({
  brand,
  menu = [],
  onNavigate,
  center,
  centerClassName = 'min-w-40',
  actions,
  pinned,
  variant = 'app',
  surfaceClassName,
  locale,
  texts,
  menuAriaLabel,
  className = '',
}: VeitHeaderBarProps) {
  const t = { ...veitHeaderTextsFor(locale), ...texts };
  const rowRef = useRef<HTMLElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);
  const measured = useRef<Measured>({
    brandRoomy: null,
    brandFull: null,
    brandCompact: null,
    menu: null,
    actionsLabeled: null,
    actionsIcon: null,
    pinnedLabeled: null,
    pinnedIcon: null,
    burger: null,
  });
  const [level, setLevel] = useState<VeitHeaderBarLevel>(0);
  const [roomy, setRoomy] = useState(false);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const panelId = useId();
  const hasMenu = menu.length > 0;
  const hasActions = actions != null && actions !== false;
  const hasCenter = center != null;

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (row == null || typeof ResizeObserver === 'undefined') return;
    const m = measured.current;
    const update = () => {
      const centerEl = centerRef.current;
      const widths = {
        available: readInnerWidth(row),
        gap: readRowGap(row),
        brandFull: width(m.brandFull),
        brandCompact: width(m.brandCompact),
        menu: hasMenu ? width(m.menu) : 0,
        center: centerEl != null ? Number.parseFloat(getComputedStyle(centerEl).minWidth) || 0 : 0,
        actionsLabeled: width(m.actionsLabeled),
        actionsIcon: width(m.actionsIcon),
        pinnedLabeled: width(m.pinnedLabeled),
        pinnedIcon: width(m.pinnedIcon),
        burger: width(m.burger),
      };
      const next = resolveVeitHeaderBarLevel(widths);
      const nextRoomy = next === 0 && resolveVeitHeaderBarRoomy(widths, width(m.brandRoomy));
      setLevel((prev) => (prev === next ? prev : next));
      setRoomy((prev) => (prev === nextRoomy ? prev : nextRoomy));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(row);
    for (const el of Object.values(m)) if (el != null) ro.observe(el);
    // Der Mittelbereich (z. B. ein später gesetztes Suchfeld) zählt mit seiner Mindestbreite.
    if (centerRef.current != null) ro.observe(centerRef.current);
    return () => ro.disconnect();
  }, [hasMenu, hasCenter]);

  const menuInPanel = hasMenu && level >= 1;
  const actionsInPanel = hasActions && level >= 3;
  const showBurger = menuInPanel || actionsInPanel;
  const compact = level >= 2;

  useEffect(() => {
    if (!showBurger) setOpen(false);
  }, [showBurger]);

  const ref = <K extends keyof Measured>(key: K) => (el: HTMLDivElement | null) => {
    measured.current[key] = el;
  };

  const measureCopies = (
    <VeitMeasureHost>
      <VeitHeaderBarContext.Provider value={{ compact: false, roomy: true }}>
        <div ref={ref('brandRoomy')} className="flex w-max items-center">
          {brand}
        </div>
      </VeitHeaderBarContext.Provider>
      <VeitHeaderBarContext.Provider value={{ compact: false, roomy: false }}>
        <div ref={ref('brandFull')} className="flex w-max items-center">
          {brand}
        </div>
      </VeitHeaderBarContext.Provider>
      <VeitHeaderBarContext.Provider value={{ compact: true, roomy: false }}>
        <div ref={ref('brandCompact')} className="flex w-max items-center">
          {brand}
        </div>
      </VeitHeaderBarContext.Provider>
      <div ref={ref('menu')} className="w-max">
        {hasMenu ? <VeitMenuItems items={menu} orientation="row" tabbable={false} /> : null}
      </div>
      <ActionsSurface surface="inline" labels close={close}>
        <div ref={ref('actionsLabeled')} className="flex w-max items-center gap-1">
          {actions}
        </div>
        <div ref={ref('pinnedLabeled')} className="flex w-max items-center gap-1">
          {pinned}
        </div>
      </ActionsSurface>
      <ActionsSurface surface="inline" labels={false} close={close}>
        <div ref={ref('actionsIcon')} className="flex w-max items-center gap-1">
          {actions}
        </div>
        <div ref={ref('pinnedIcon')} className="flex w-max items-center gap-1">
          {pinned}
        </div>
      </ActionsSurface>
      <div ref={ref('burger')} className="w-max">
        {hasMenu || hasActions ? <span className="btn-icon-sm block" /> : null}
      </div>
    </VeitMeasureHost>
  );

  return (
    <VeitHeaderBarContext.Provider value={{ compact, roomy }}>
      <header
        ref={rowRef}
        className={`flex min-w-0 flex-nowrap items-center gap-2 text-foreground ${LAYOUT[variant]} ${surfaceClassName ?? SURFACE[variant]} ${className}`.trim()}
      >
        {measureCopies}
        {brand != null ? <div className="flex min-w-0 shrink-0 items-center">{brand}</div> : null}
        {hasMenu && !menuInPanel ? (
          <nav aria-label={menuAriaLabel ?? t.navigation} className="shrink-0">
            <VeitMenuItems items={menu} orientation="row" onNavigate={onNavigate} />
          </nav>
        ) : null}
        {center != null ? (
          <div ref={centerRef} className={`flex flex-1 items-center ${centerClassName}`.trim()}>
            {center}
          </div>
        ) : (
          <div className="flex-1" aria-hidden />
        )}
        {hasActions && !actionsInPanel ? (
          <ActionsSurface surface="inline" labels={!compact} close={close}>
            <div className="flex shrink-0 items-center gap-1">{actions}</div>
          </ActionsSurface>
        ) : null}
        {pinned != null ? (
          <ActionsSurface surface="inline" labels={!compact} close={close}>
            <div className="flex shrink-0 items-center gap-1">{pinned}</div>
          </ActionsSurface>
        ) : null}
        {showBurger ? (
          <VeitMenuBurger open={open} onOpenChange={setOpen} texts={t} panelId={panelId}>
            {menuInPanel ? (
              <nav aria-label={menuAriaLabel ?? t.navigation}>
                <VeitMenuItems items={menu} orientation="column" onNavigate={onNavigate} onAfterSelect={close} />
              </nav>
            ) : null}
            {menuInPanel && actionsInPanel ? <hr className="my-1 border-border" /> : null}
            {actionsInPanel ? (
              <ActionsSurface surface="menu" labels close={close}>
                <div className="flex flex-col gap-1">{actions}</div>
              </ActionsSurface>
            ) : null}
          </VeitMenuBurger>
        ) : null}
      </header>
    </VeitHeaderBarContext.Provider>
  );
}

function ActionsSurface({
  surface,
  labels,
  close,
  children,
}: {
  surface: 'inline' | 'menu';
  labels: boolean;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <VeitInlineActionLayoutProvider compact={!labels} showInlineLabels={labels}>
      <VeitInlineActionMenuProvider surface={surface} closeMenu={close}>
        {children}
      </VeitInlineActionMenuProvider>
    </VeitInlineActionLayoutProvider>
  );
}

export type VeitHeaderBrandProps = {
  /** Logo als Bild (meist `/app-icon.svg` aus `veit-app-icons`), quadratisch in Icon-Größe. */
  logoSrc?: string;
  /** Logo als Element statt `logoSrc` (z. B. ein SVG mit eigener Breite). */
  logo?: ReactNode;
  /** Name der App; bei wenig Platz nur für Screenreader. */
  name: string;
  /** Zusatz hinter dem Namen; nur wenn auch damit alles in die Zeile passt. */
  tagline?: string;
  className?: string;
};

/** Logo und Name für den Slot `brand` von `VeitHeaderBar`. Den Link zur Startseite setzt der Host drumherum. */
export function VeitHeaderBrand({ logoSrc, logo, name, tagline, className = '' }: VeitHeaderBrandProps) {
  const { compact, roomy } = useVeitHeaderBar();
  return (
    <span className={`flex min-w-0 items-center gap-2 ${className}`.trim()}>
      {logoSrc ? <img src={logoSrc} alt="" className="size-8 shrink-0 rounded-lg" /> : null}
      {logo != null ? <span className="flex shrink-0 items-center">{logo}</span> : null}
      <strong className={compact ? 'sr-only' : 'whitespace-nowrap font-display text-base font-bold tracking-tight'}>{name}</strong>
      {tagline && roomy ? <span className="whitespace-nowrap text-sm text-muted-foreground">{tagline}</span> : null}
    </span>
  );
}

export type VeitHeaderActionProps = {
  /** Icon in `size-4`, z. B. `<LogIn className="size-4" />`. */
  icon: ReactNode;
  /** Sichtbarer Text, solange Platz ist; sonst aria-label und Tooltip. */
  label: string;
  /** Tooltip/aria-label, wenn es mehr sagen soll als `label` (z. B. „Abmelden (name@example.org)“). */
  title?: string;
  onClick?: () => void;
  /** Link statt Knopf: ein Element wie `<Link to="/konto" />` oder `<a href="…" />`; bekommt Klassen und Inhalt. */
  link?: ReactElement;
  /** `primary` für die Hauptaktion (z. B. Neu). Standard `ghost`. */
  variant?: Extract<VeitButtonVariant, 'primary' | 'secondary' | 'ghost'>;
  /** Hervorgehoben (aktueller Bereich). */
  active?: boolean;
  /** Text auch in der Leiste nie zeigen (nur Icon); im Hamburger steht er trotzdem. */
  iconOnly?: boolean;
  disabled?: boolean;
};

const ACTION_VARIANT = {
  primary: 'bg-primary text-primary-foreground hover:opacity-90',
  secondary: 'border border-border bg-muted text-foreground hover:bg-border/40',
  ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
} as const;

/**
 * Eine Aktion der Kopfzeile: mit Text, bei wenig Platz nur Icon, im Hamburger als Zeile mit Text. Funktioniert in
 * `actions` und `pinned` von `VeitHeaderBar` und überall, wo `VeitInlineActionMenuProvider` gesetzt ist.
 */
export function VeitHeaderAction({
  icon,
  label,
  title,
  onClick,
  link,
  variant = 'ghost',
  active = false,
  iconOnly = false,
  disabled,
}: VeitHeaderActionProps) {
  const menu = useVeitInlineActionMenu();
  const { showInlineLabels } = useVeitInlineActionLayout();
  const inMenu = menu?.surface === 'menu';
  const showLabel = inMenu || (showInlineLabels && !iconOnly);
  const tone = active ? 'bg-primary/10 text-primary' : ACTION_VARIANT[variant];
  const shape = inMenu
    ? 'w-full justify-start rounded-lg px-3 py-2'
    : showLabel
      ? 'h-9 rounded-lg px-3'
      : 'size-9 rounded-lg p-0';
  const className = `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-sm font-medium no-underline transition disabled:pointer-events-none disabled:opacity-50 ${shape} ${tone}`;
  const handleClick = () => {
    onClick?.();
    if (inMenu) menu?.closeMenu();
  };
  const content = (
    <>
      <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden>
        {icon}
      </span>
      {showLabel ? <span className="truncate">{label}</span> : null}
    </>
  );
  const a11y = {
    'aria-label': showLabel && !title ? undefined : (title ?? label),
    title: title ?? (showLabel ? undefined : label),
    'aria-current': active ? ('page' as const) : undefined,
  };
  if (link != null && isValidElement(link)) {
    return (
      <Slot className={className} onClick={handleClick} {...a11y}>
        {cloneElement(link as ReactElement<{ children?: ReactNode }>, undefined, content)}
      </Slot>
    );
  }
  return (
    <button type="button" className={className} onClick={handleClick} disabled={disabled} {...a11y}>
      {content}
    </button>
  );
}
