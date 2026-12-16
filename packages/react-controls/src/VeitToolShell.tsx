import { Slot } from '@radix-ui/react-slot';
import { ArrowLeft, LayoutList, Maximize2, Settings } from 'lucide-react';
import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';

import { type VeitHeaderBarAccount, type VeitHeaderBarNotifications } from './VeitHeaderAccountMenu.js';
import { VeitHeaderAction, VeitHeaderBar, useVeitHeaderBar } from './VeitHeaderBar.js';
import { useVeitInlineActionLayout } from './VeitInlineActionLayoutContext.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import type { VeitMenuNavigate } from './VeitMenuBar.js';
import { VeitErrorBoundary } from './VeitErrorBoundary.js';
import { VeitToolShellDetailContext } from './veitToolShellDetail.js';
import { VeitPeriodNav, type VeitFilterBarPeriod } from './VeitFilterBar.js';
import { VeitSelect } from './VeitSelect.js';
import { veitFilterBarTextsFor } from './veitFilterBarLayout.js';
import { VeitTabBar, VeitTabPanel, type VeitTabBarItem } from './VeitTabBar.js';
import { VeitWorkspace, type VeitWorkspacePanel } from './VeitWorkspace.js';
import { useVeitContainerStage, VeitContainerStageProvider } from './useVeitContainerStage.js';
import { useVeitFit } from './useVeitFit.js';
import type { VeitHeaderBarLevel } from './veitHeaderBarLayout.js';
import { veitToolShellBars } from './veitCompact.js';
import type { VeitBreadcrumb } from './veitHeadLayout.js';
import { veitTabId } from './veitTabBarLayout.js';
import {
  resolveVeitToolShellNesting,
  resolveVeitToolShellRow,
  VEIT_TOOL_SHELL_GUTTER,
  veitToolShellFabClearance,
  veitToolShellParts,
  veitToolShellPrimaryPlacement,
  veitToolShellTextsFor,
  veitToolShellWorkspace,
  type VeitToolShellContent,
  type VeitToolShellTexts,
  type VeitToolShellVariant,
  type VeitToolShellWidgetSize,
} from './veitToolShellLogic.js';

/** Primäraktion („Neuer Termin“, „Passwort hinzufügen“): Knopf (`onClick`) oder Link (`<Link to="…" />`). */
export type VeitToolShellAction = {
  /** Icon in `size-4`, z. B. `<Plus className="size-4" />`. */
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  link?: ReactElement;
};

/** Ansicht derselben Daten (Liste/Monat/Woche): `VeitTabBar variant="segmented"` als Auswahl. */
export type VeitToolShellViews<T extends string = string> = {
  items: readonly VeitTabBarItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
};

export type VeitToolShellProps<TTab extends string = string, TView extends string = string> = {
  /** Icon des Werkzeugs in `size-4`. */
  icon?: ReactNode;
  /** Name des Werkzeugs; Überschrift (`h1`, im Widget `h2`). */
  title: string;
  /** Zweite Zeile unter dem Titel (z. B. Organisation), solange die Kopfzeile Text zeigt. */
  context?: ReactNode;
  /** Ziel des Zurück-Links (nur `page`); ohne: die letzte Brotkrume. Navigation über `onNavigate`. */
  backTo?: string;
  /** Kette über dem Werkzeug; steht statt `context` in der zweiten Zeile (nur `page`). */
  breadcrumbs?: readonly VeitBreadcrumb[];
  /** Navigation ohne Seitenwechsel für Zurück, Brotkrumen und Routen-Reiter (`href`). */
  onNavigate?: VeitMenuNavigate;
  /**
   * Hauptaktion: angeheftet im Kopf; wenn die Kopfzeile nur noch Icons zeigt (Stufe 2/3), als schwebender Knopf unten
   * rechts (nur `page`). Nicht in `embed`.
   */
  primaryAction?: VeitToolShellAction;
  /**
   * Seitenaktionen als `VeitHeaderAction` in fester Reihenfolge: werkzeugeigene, dann Daten (Import/Export), dann
   * Tags. Das Zahnrad kommt über `settings` immer zuletzt. Nur `page`.
   */
  actions?: ReactNode;
  /** Zahnrad „Einstellungen“ als letzte Seitenaktion (Knopf oder Link). Nur `page`. */
  settings?: { onClick?: () => void; link?: ReactElement };
  /** Glocke und Konto-Menü der Kopfzeile, wenn der Werkzeugkopf zugleich der Seitenkopf ist. Nur `page`. */
  notifications?: VeitHeaderBarNotifications;
  account?: VeitHeaderBarAccount;
  /** Reiter = Datenbereiche (`VeitTabBar`, gemessen mit „Mehr“). Mit `href` je Reiter: Navigation (`onNavigate`). */
  tabs?: readonly VeitTabBarItem<TTab>[];
  tab?: TTab;
  onTabChange?: (tab: TTab) => void;
  /** Ansicht = Darstellung derselben Daten; neben den Reitern, wenn alles passt, sonst darunter. */
  views?: VeitToolShellViews<TView>;
  /**
   * Zeitraum „‹ Heute ›“ mit Beschriftung (Kalender, Budget). Steht in derselben Zeile wie die Ansicht; passt die
   * Segmentgruppe nicht daneben, wird die Ansicht zur Auswahlliste. Mit Reitern: eigene Zeile darunter.
   */
  period?: VeitFilterBarPeriod;
  /** `VeitFilterBar` (Suche, Filter); nicht im Widget. Einen Zeitraum besser über `period`. */
  filterBar?: ReactNode;
  /** Panels von `VeitWorkspace`: `start` (z. B. Kalender-Miniatur), `end` = Detailspalte mit `open`/`onClose`. */
  start?: VeitWorkspacePanel;
  end?: VeitWorkspacePanel;
  /** `scroll` (Standard): Inhalt scrollt; `locked`: füllt die Höhe, scrollt selbst; `canvas`: Kinder sind die Fläche. */
  content?: VeitToolShellContent;
  /** `page` (Standard), `widget` (Startseite, feste Höhe) oder `embed` (öffentliche Einbettung, nur Ansehen). */
  variant?: VeitToolShellVariant;
  /** Nur `widget`: feste Höhe S/M/L (Tokens). */
  widgetSize?: VeitToolShellWidgetSize;
  /** Nur `widget`: „Vollansicht öffnen“ als Knopf … */
  onOpenFull?: () => void;
  /** … oder als Link (`<Link to="…" />`). */
  openFullLink?: ReactElement;
  /** Nur `embed`: Marke hinter „Bereitgestellt von“ (z. B. Logo und Name, gern als Link). */
  brand?: ReactNode;
  children?: ReactNode;
  locale?: string;
  texts?: Partial<VeitToolShellTexts>;
  className?: string;
};

const WIDGET_HEIGHT: Record<VeitToolShellWidgetSize, string> = {
  s: 'h-tool-widget-s',
  m: 'h-tool-widget-m',
  l: 'h-tool-widget-l',
};

/** Variante der umgebenden `VeitToolShell` (für verschachtelte Hüllen ohne eigenen Kopf). */
const VeitToolShellNestingContext = createContext<VeitToolShellVariant | null>(null);

/** `true` innerhalb einer `VeitToolShell` (z. B. ein Werkzeug im Widget): ein eigener Kopf entfällt dort. */
export function useVeitToolShellNested(): boolean {
  return useContext(VeitToolShellNestingContext) != null;
}

const ROW_PARTS = ['tabs', 'views', 'period'] as const;
type RowPart = (typeof ROW_PARTS)[number];

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function NavLink({
  href,
  onNavigate,
  className,
  ariaLabel,
  children,
}: {
  href: string;
  onNavigate?: VeitMenuNavigate;
  className: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={className}
      onClick={(event) => {
        if (onNavigate && isPlainClick(event)) {
          event.preventDefault();
          onNavigate(href);
        }
      }}
    >
      {children}
    </a>
  );
}

const BACK_CLASS =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground no-underline transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:size-11';
const CRUMB_CLASS =
  'min-w-0 truncate rounded-sm text-muted-foreground no-underline underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/** Linker Teil des Kopfs: Zurück, Icon, Titel und zweite Zeile. Ab Stufe 2 der Kopfzeile ohne zweite Zeile. */
function ToolBrand({
  icon,
  title,
  heading,
  backTo,
  second,
  onNavigate,
  texts,
}: {
  icon?: ReactNode;
  title: string;
  heading: 'h1' | 'h2';
  backTo?: string;
  second?: ReactNode;
  onNavigate?: VeitMenuNavigate;
  texts: VeitToolShellTexts;
}) {
  const { compact } = useVeitHeaderBar();
  const Heading = heading;
  return (
    <span className="flex min-w-0 items-center gap-2">
      {backTo ? (
        <NavLink href={backTo} onNavigate={onNavigate} className={BACK_CLASS} ariaLabel={texts.back}>
          <ArrowLeft className="size-5" aria-hidden />
        </NavLink>
      ) : null}
      {icon != null ? (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary" aria-hidden>
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-col">
        <Heading
          title={title}
          className={`m-0 truncate font-display text-base leading-tight font-bold tracking-tight text-foreground ${compact ? 'max-w-44' : 'whitespace-nowrap'}`}
        >
          {title}
        </Heading>
        {!compact && second != null ? (
          <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">{second}</span>
        ) : null}
      </span>
    </span>
  );
}

/** Primäraktion im Kopf. Als schwebender Knopf bleibt sie nur in der Messkopie stehen (stabile Stufe). */
/** Schmal: wechselt zur nächsten Ansicht; Icon und Name zeigen das Ziel. */
function ViewToggleAction<T extends string>({ views, label }: { views: VeitToolShellViews<T>; label: string }) {
  const index = Math.max(0, views.items.findIndex((item) => item.id === views.value));
  const next = views.items[(index + 1) % views.items.length]!;
  const name = typeof next.label === 'string' ? next.label : String(next.id);
  return (
    <VeitHeaderAction
      icon={next.icon ?? <LayoutList className="size-4" />}
      label={`${views.ariaLabel ?? label}: ${name}`}
      onClick={() => views.onChange(next.id)}
    />
  );
}

function HeaderPrimary({ action, floating }: { action: VeitToolShellAction; floating: boolean }) {
  const { measuring } = useVeitHeaderBar();
  if (floating && !measuring) return null;
  return <VeitHeaderAction variant="primary" icon={action.icon} label={action.label} onClick={action.onClick} link={action.link} />;
}

/** Schwebender Knopf (mit Text) für die Primäraktion. */
function FloatingPrimary({ action }: { action: VeitToolShellAction }) {
  const className =
    'inline-flex h-tool-fab items-center gap-2 rounded-2xl bg-primary ps-4 pe-5 text-sm font-semibold whitespace-nowrap text-primary-foreground no-underline shadow-lg transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
  const content = (
    <>
      <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden>
        {action.icon}
      </span>
      <span>{action.label}</span>
    </>
  );
  if (action.link != null && isValidElement(action.link)) {
    return (
      <Slot className={className} onClick={action.onClick}>
        {cloneElement(action.link as ReactElement<{ children?: ReactNode }>, undefined, content)}
      </Slot>
    );
  }
  return (
    <button type="button" className={className} onClick={action.onClick}>
      {content}
    </button>
  );
}

/** Einbettung: „Bereitgestellt von“ + Marke; ab Stufe 2 nur die Marke. */
function PoweredBy({ brand, label }: { brand: ReactNode; label: string }) {
  const { showInlineLabels } = useVeitInlineActionLayout();
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {showInlineLabels ? <span className="whitespace-nowrap">{label}</span> : <span className="sr-only">{label}</span>}
      <span className="flex items-center text-foreground">{brand}</span>
    </span>
  );
}

/**
 * Seitenrahmen eines Werkzeugs (Komponente 21, K3): Kopf (`VeitHeaderBar`, gemessen) mit Zurück, Icon, Titel,
 * Seitenaktionen, Zahnrad und angehefteter Primäraktion; darunter Reiter (`VeitTabBar`) und Ansicht (`segmented`) in
 * einer Zeile, wenn sie passen; `VeitFilterBar`; der Inhalt läuft über `VeitWorkspace` (`main` bzw. Fläche, Panels
 * `start`/`end`). Zeigt die Kopfzeile nur noch Icons, wird die Primäraktion zum schwebenden Knopf unten rechts.
 * Varianten `page`, `widget` (feste Höhe S/M/L, „Vollansicht öffnen“) und `embed` (Mini-Kopf mit Marke).
 */
export function VeitToolShell<TTab extends string = string, TView extends string = string>({
  icon,
  title,
  context,
  backTo,
  breadcrumbs,
  onNavigate,
  primaryAction,
  actions,
  settings,
  notifications,
  account,
  tabs,
  tab,
  onTabChange,
  views,
  period,
  filterBar,
  start,
  end,
  content = 'scroll',
  variant: ownVariant = 'page',
  widgetSize = 'm',
  onOpenFull,
  openFullLink,
  brand,
  children,
  locale,
  texts: textsProp,
  className = '',
}: VeitToolShellProps<TTab, TView>) {
  const t = { ...veitToolShellTextsFor(locale), ...textsProp };
  const nesting = resolveVeitToolShellNesting({ variant: ownVariant, outer: useContext(VeitToolShellNestingContext) });
  const variant = nesting.variant;
  const nested = !nesting.header;
  const parts = veitToolShellParts(variant);
  const rootRef = useRef<HTMLDivElement>(null);
  const stage = useVeitContainerStage(rootRef);
  const gutter = VEIT_TOOL_SHELL_GUTTER[stage];
  const [headerLevel, setHeaderLevel] = useState<VeitHeaderBarLevel>(0);
  const placement = veitToolShellPrimaryPlacement({
    variant,
    hasPrimary: nesting.primary && primaryAction != null,
    headerLevel,
  });
  const workspace = veitToolShellWorkspace(content);

  // Kopf
  const crumbs = parts.back && breadcrumbs != null && breadcrumbs.length > 0 ? breadcrumbs : null;
  const back = parts.back ? (backTo ?? crumbs?.[crumbs.length - 1]?.to) : undefined;
  const second =
    crumbs != null ? (
      <nav aria-label={t.breadcrumbs} className="min-w-0">
        <ol className="m-0 flex min-w-0 list-none items-center gap-1 p-0">
          {crumbs.map((crumb, i) => (
            <li key={crumb.to} className="flex min-w-0 items-center gap-1">
              {i > 0 ? <span aria-hidden>/</span> : null}
              <NavLink href={crumb.to} onNavigate={onNavigate} className={CRUMB_CLASS}>
                {crumb.label}
              </NavLink>
            </li>
          ))}
        </ol>
      </nav>
    ) : (
      context
    );
  const settingsNode =
    parts.actions && settings != null ? (
      <VeitHeaderAction icon={<Settings className="size-4" />} label={t.settings} onClick={settings.onClick} link={settings.link} />
    ) : null;
  const hasActions = parts.actions && ((actions != null && actions !== false) || settingsNode != null);
  const openFull =
    parts.openFull && (onOpenFull != null || openFullLink != null) ? (
      <VeitHeaderAction iconOnly icon={<Maximize2 className="size-4" />} label={t.openFull} onClick={onOpenFull} link={openFullLink} />
    ) : null;
  const pinned =
    placement !== 'none' || openFull != null || (parts.brand && brand != null) ? (
      <>
        {primaryAction != null && placement !== 'none' ? (
          <HeaderPrimary action={primaryAction} floating={placement === 'floating'} />
        ) : null}
        {openFull}
        {parts.brand && brand != null ? <PoweredBy brand={brand} label={t.poweredBy} /> : null}
      </>
    ) : undefined;

  // Reiter und Ansicht
  const showTabs = parts.tabs && tabs != null && tabs.length > 0;
  // Ein Detail füllt den Rahmen (SplitView schmal): Leisten und schwebender Knopf treten zurück.
  const [detailFocus, setDetailFocus] = useState(false);
  const viewsAvailable = !detailFocus && parts.tabs && views != null && views.items.length > 0;
  const showPeriod = !detailFocus && parts.filterBar && period != null;
  // Nur Ansichten (keine Reiter, kein Zeitraum) auf schmalem Rahmen: Umschalter als Icon in der Kopfzeile statt
  // einer eigenen Zeile.
  const viewsInHeader = viewsAvailable && !showTabs && !showPeriod && parts.actions && stage === 'compact';
  const showViews = viewsAvailable && !viewsInHeader;
  const viewHeaderAction = viewsInHeader ? <ViewToggleAction views={views} label={t.views} /> : null;
  const periodTexts = veitFilterBarTextsFor(locale);
  const tabValue = (tab ?? tabs?.[0]?.id ?? '') as TTab;
  const tabSemantics = tabs?.some((item) => item.href != null) ? 'nav' : 'tabs';
  const panelId = useId();
  const {
    level: row,
    rootRef: rowRef,
    measure,
  } = useVeitFit<RowPart, 'single' | 'stacked' | 'select'>({
    parts: ROW_PARTS,
    initial: 'single',
    resolve: ({ available, gap, parts: w }) =>
      resolveVeitToolShellRow({ available, gap, tabs: w.tabs, views: w.views, period: w.period }),
    deps: [showTabs, showViews, showPeriod],
  });
  const tabBar = (measuring: boolean) =>
    showTabs ? (
      <VeitTabBar
        value={tabValue}
        items={tabs}
        onChange={onTabChange}
        onNavigate={onNavigate ? (href) => onNavigate(href) : undefined}
        semantics={tabSemantics}
        panelId={!measuring && tabSemantics === 'tabs' ? panelId : undefined}
        ariaLabel={t.tabs}
        locale={locale}
      />
    ) : null;
  const viewBar = showViews ? (
    <VeitTabBar
      variant="segmented"
      size="sm"
      value={views.value}
      items={views.items}
      onChange={views.onChange}
      ariaLabel={views.ariaLabel ?? t.views}
      locale={locale}
    />
  ) : null;
  const viewSelect = showViews ? (
    <div className="w-max max-w-full shrink-0">
      <VeitSelect
        value={views.value}
        onValueChange={(value) => views.onChange(value as TView)}
        options={views.items.map((item) => ({ value: item.id, label: item.label }))}
        aria-label={views.ariaLabel ?? t.views}
      />
    </div>
  ) : null;
  const periodNav = (fill: boolean, compact = false) =>
    showPeriod ? <VeitPeriodNav period={period} t={periodTexts} fill={fill} compact={compact} /> : null;
  const stacked = showTabs && showViews && row === 'stacked';
  // Ohne Reiter teilen sich Ansicht und Zeitraum eine Zeile (eine Leiste statt zwei).
  const periodInRow = showPeriod && !showTabs;
  const measureHost = (
    <VeitMeasureHost>
      <div ref={measure('tabs')} className="w-max">
        {tabBar(true)}
      </div>
      <div ref={measure('views')} className="w-max">
        {viewBar}
      </div>
      <div ref={measure('period')} className="w-max">
        {periodNav(false)}
      </div>
    </VeitMeasureHost>
  );
  const tabsRow = periodInRow ? (
    <div ref={rowRef as RefObject<HTMLDivElement>} className={`flex min-w-0 shrink-0 items-center gap-x-3 py-2 ${gutter}`}>
      {measureHost}
      {showViews ? <div className="flex shrink-0">{row === 'select' ? viewSelect : viewBar}</div> : null}
      <div className="flex min-w-0 flex-1 justify-end">{periodNav(!showViews, row === 'select')}</div>
    </div>
  ) : showTabs || showViews ? (
    <div ref={rowRef as RefObject<HTMLDivElement>} className={`flex min-w-0 shrink-0 flex-wrap items-end gap-x-3 ${gutter}`}>
      {measureHost}
      {showTabs ? <div className="min-w-0 flex-1">{tabBar(false)}</div> : null}
      {showViews ? <div className={stacked || !showTabs ? 'flex basis-full py-2' : 'flex shrink-0 py-1.5'}>{viewBar}</div> : null}
    </div>
  ) : null;
  // Gestapelte Leisten teilen sich einen Abstand (8 px statt 16 px), der Inhalt beginnt darunter 8 px tiefer.
  const hasFilterBar = !detailFocus && parts.filterBar && filterBar != null && filterBar !== false;
  const bars = veitToolShellBars({
    tabsRow: periodInRow || (showViews && (stacked || !showTabs)) ? 'padded' : showTabs ? 'flush' : 'none',
    period: showPeriod && !periodInRow,
    filterBar: hasFilterBar,
  });
  const periodRow = showPeriod && !periodInRow ? <div className={`shrink-0 ${bars.period} ${gutter}`}>{periodNav(true)}</div> : null;

  // Inhalt
  const floating =
    placement === 'floating' && primaryAction != null && !detailFocus ? <FloatingPrimary action={primaryAction} /> : null;
  const clearance = veitToolShellFabClearance({ content, floating: floating != null });
  const contentClass =
    content === 'locked'
      ? `flex min-h-0 flex-1 flex-col pt-2 ${clearance ? 'pb-tool-fab-clearance' : 'pb-3'} ${gutter}`
      : `flex flex-col gap-4 ${bars.content} ${clearance ? 'pb-tool-fab-clearance' : 'pb-3'} ${gutter}`;
  const body = workspace.padded ? <div className={contentClass}>{children}</div> : children;
  const tabPanel =
    showTabs && tabSemantics === 'tabs' && !workspace.asSurface ? (
      content === 'scroll' ? (
        <VeitTabPanel id={panelId} value={tabValue} items={tabs} onChange={onTabChange}>
          {body}
        </VeitTabPanel>
      ) : (
        // Kein Wischen zwischen Reitern auf einer Fläche, die selbst waagrecht scrollt oder zieht (Board, Monat).
        <div id={panelId} role="tabpanel" aria-labelledby={veitTabId(panelId, tabValue)} className="flex min-h-0 min-w-0 flex-1 flex-col">
          {body}
        </div>
      )
    ) : (
      body
    );

  const workspaceNode = (
    <VeitWorkspace
      surface={workspace.asSurface ? children : undefined}
      surfaceMode={workspace.surfaceMode}
      main={workspace.asSurface ? undefined : tabPanel}
      mainFill={workspace.mainFill}
      start={parts.panels ? start : undefined}
      end={parts.panels ? end : undefined}
      floating={floating}
      locale={locale}
    />
  );

  const rootClass = nested
    ? 'flex h-full min-h-0 w-full min-w-0 flex-1 flex-col'
    : variant === 'widget'
      ? `flex ${WIDGET_HEIGHT[widgetSize]} min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground`
      : 'flex h-full min-h-0 w-full min-w-0 flex-col bg-background text-foreground';
  const Root = variant === 'widget' && !nested ? 'section' : 'div';

  return (
    <VeitContainerStageProvider stage={stage}>
      <VeitToolShellNestingContext.Provider value={variant}>
      <VeitToolShellDetailContext.Provider value={setDetailFocus}>
        <Root
          ref={rootRef}
          aria-label={variant === 'widget' && !nested ? title : undefined}
          data-variant={variant}
          data-nested={nested ? '' : undefined}
          data-stage={stage}
          className={`${rootClass} ${className}`.trim()}
        >
          {nested ? null : (
            <VeitHeaderBar
              className="shrink-0"
              variant={variant === 'widget' ? 'panel' : 'app'}
              surfaceClassName={variant === 'widget' ? 'border-b border-border' : undefined}
              brand={
                <ToolBrand
                  icon={icon}
                  title={title}
                  heading={variant === 'widget' ? 'h2' : 'h1'}
                  backTo={back}
                  second={second}
                  onNavigate={onNavigate}
                  texts={t}
                />
              }
              actions={
                hasActions || viewHeaderAction != null ? (
                  <>
                    {viewHeaderAction}
                    {actions}
                    {settingsNode}
                  </>
                ) : undefined
              }
              pinned={pinned}
              notifications={parts.actions ? notifications : undefined}
              account={parts.actions ? account : undefined}
              onNavigate={onNavigate}
              onLevelChange={setHeaderLevel}
              locale={locale}
            />
          )}
          {detailFocus ? null : tabsRow}
          {periodRow}
          {hasFilterBar ? <div className={`shrink-0 ${bars.filterBar} ${gutter}`}>{filterBar}</div> : null}
          <div className="relative flex min-h-0 flex-1 flex-col">
            {variant === 'widget' && !nested ? (
              // Ein abstürzendes Widget zeigt nur bei sich „Erneut versuchen“ und reißt die Startseite nicht mit.
              <VeitErrorBoundary variant="embedded" locale={locale}>
                {workspaceNode}
              </VeitErrorBoundary>
            ) : (
              workspaceNode
            )}
          </div>
        </Root>
      </VeitToolShellDetailContext.Provider>
      </VeitToolShellNestingContext.Provider>
    </VeitContainerStageProvider>
  );
}
