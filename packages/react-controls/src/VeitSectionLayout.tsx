import { ChevronRight } from 'lucide-react';
import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useVeitSwipe } from '@veit/react-dnd';

import { ArrowLeft } from 'lucide-react';

import { VeitBackButton } from './VeitBackButton.js';
import { VeitSectionBackProvider, type VeitSectionBack } from './VeitSectionBack.js';
import { VeitList, VeitListItem } from './VeitListItem.js';
import { VeitSelect } from './VeitSelect.js';
import { VeitTabBar } from './VeitTabBar.js';
import { useVeitContainerStage, useVeitInnerWidth } from './useVeitContainerStage.js';
import { useVeitPageMain } from './veitPageAside.js';
import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { veitPageGap } from './veitCompact.js';
import { veitLayoutTextsFor, type VeitLayoutTexts } from './veitLayoutTexts.js';
import {
  orderVeitSections,
  resolveVeitSectionNav,
  resolveVeitSectionSpy,
  resolveVeitSectionStage,
  VEIT_SECTION_MIN_SECTIONS,
  VEIT_SECTION_SPY_OFFSET_PX,
  veitScrolledToEnd,
  veitSectionFromHash,
  veitSectionGroups,
  veitSectionNeighbors,
  type VeitSectionLike,
  type VeitSectionMode,
  type VeitSectionNarrow,
} from './veitSectionLayoutLogic.js';

export type VeitSection = VeitSectionLike & {
  label: string;
  /** Icon vor dem Text (z. B. `<Shield className="size-4" />`). */
  icon?: ReactNode;
  /** Kurzstatus in der Übersichtsliste (kompakt, `hub`), z. B. „Passwort · App · 2 Passkeys“. */
  summary?: ReactNode;
  /** Hinter dem Text, z. B. `VeitStatusBadge` oder `VeitCountBadge`. */
  badge?: ReactNode;
  /** Nur `routes`: Ziel der Unterroute (z. B. `/konto/sicherheit`). */
  path?: string;
};

export type VeitSectionLayoutProps = {
  /** Abschnitte in Lesereihenfolge; `danger` steht immer zuletzt. */
  sections: readonly VeitSection[];
  /**
   * `anchor` (Standard): alle Abschnitte auf einer Seite, Kinder sind `VeitSettingsSection`/`VeitPanel` mit gleicher
   * `id`, Navigation springt und folgt dem Scrollen. `routes`: je Abschnitt eine Unterroute; Kinder sind der Inhalt
   * des aktiven Abschnitts (z. B. `<Outlet />`).
   */
  mode?: VeitSectionMode;
  /** Kompakt: `hub` (Übersichtsliste, Abschnitt als eigene Ansicht mit Zurück) oder `select` (Auswahl „Abschnitt“). */
  narrow?: VeitSectionNarrow;
  /** Nur `routes`: id des aktiven Abschnitts (aus der Route); `null` = Übersicht. */
  active?: string | null;
  /** Nur `routes`: Navigation ohne Seitenwechsel (z. B. `navigate` von React Router); ohne folgt der Browser dem Link. */
  onNavigate?: (path: string, id: string) => void;
  /** Nur `routes` + `hub`: Ziel von „Zurück“, wenn kein Abschnitt `overview` ist. */
  hubPath?: string;
  /**
   * Nur `routes`: Unterseite innerhalb des aktiven Abschnitts (z. B. Detail `/konto/gruppen/:id` unter „Gruppen“).
   * Zurück führt dann in jeder Stufe zu `path` (eigene Zeile „← label“ über dem Inhalt), kompakt statt zur Übersicht.
   */
  back?: { path: string; label: string };
  /** Über der Abschnittsliste (breit) bzw. der Übersichtsliste (kompakt), z. B. Avatar und Name. */
  header?: ReactNode;
  /** Unter der Abschnittsliste (breit), sonst nach dem Inhalt, z. B. „Datenauskunft anfordern“. */
  asideExtra?: ReactNode;
  /** `anchor`: unter so vielen Abschnitten keine Navigation unterhalb von „breit“ (Standard 4). */
  minSections?: number;
  /** Name der Navigation. */
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitLayoutTexts>;
  className?: string;
  children?: ReactNode;
};

const LINK_BASE =
  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11';

function linkClass(active: boolean, danger: boolean): string {
  if (danger) return `${LINK_BASE} text-destructive hover:bg-destructive/10${active ? ' bg-destructive/10 font-medium' : ''}`;
  return active
    ? `${LINK_BASE} bg-primary/10 font-medium text-primary`
    : `${LINK_BASE} text-muted-foreground hover:bg-muted hover:text-foreground`;
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

function childId(child: ReactNode): string | undefined {
  if (!isValidElement(child)) return undefined;
  const id = (child as ReactElement<{ id?: unknown }>).props.id;
  return typeof id === 'string' ? id : undefined;
}

/** Nächster scrollender Vorfahre, sonst das Dokument. */
function scrollParentOf(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    const overflowY = getComputedStyle(node).overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

function SectionIcon({ icon, danger }: { icon: ReactNode; danger?: boolean }) {
  return (
    <span
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg ${danger ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'}`}
      aria-hidden
    >
      {icon}
    </span>
  );
}

/**
 * Abschnitte mit Navigation (Komponentenplan Nr. 17) für Einstellungen (Konto, Organisation, Tool) und Lesetexte
 * (FAQ, API-Doku, Datenschutz). Gemessen am eigenen Container (`useVeitContainerStage`):
 * - **breit**: linke, mitlaufende Abschnittsliste (240 px) mit Scroll-Spy (`anchor`) bzw. aktiver Route (`routes`);
 * - **mittel**: klebende Reiter (`VeitTabBar semantics="nav"`) über dem Inhalt;
 * - **kompakt**: `hub` = Übersichtsliste mit Kurzstatus und Chevron, jeder Abschnitt eine eigene Ansicht mit Zurück
 *   (waagrecht wischen = Nachbarabschnitt), oder `select` = Auswahl „Abschnitt“.
 *
 * Gefahrenzonen (`danger`) stehen immer zuletzt, in Navigation und (bei `anchor`) im Inhalt. Maße, Lesekante und
 * Stufen sind fest (Grundregel 6).
 */
export function VeitSectionLayout({
  sections,
  mode = 'anchor',
  narrow,
  active,
  onNavigate,
  hubPath,
  back: subBack,
  header,
  asideExtra,
  minSections = VEIT_SECTION_MIN_SECTIONS,
  ariaLabel,
  locale,
  texts: textOverrides,
  className = '',
  children,
}: VeitSectionLayoutProps) {
  const texts = veitLayoutTextsFor(locale, textOverrides);
  const rootRef = useRef<HTMLDivElement>(null);
  const ownStage = useVeitContainerStage(rootRef);
  const ownWidth = useVeitInnerWidth(rootRef);
  // In der Hauptspalte einer `VeitPage` gilt deren Stufe (gemessen ohne den Seitenrand), sonst die eigene.
  const stage = resolveVeitSectionStage(ownStage, ownWidth, useVeitPageMain());
  const ordered = useMemo(() => orderVeitSections(sections), [sections]);
  const groups = useMemo(() => veitSectionGroups(ordered), [ordered]);
  const nav = resolveVeitSectionNav({
    stage,
    mode,
    narrow: narrow ?? (mode === 'routes' ? 'hub' : 'select'),
    count: ordered.length,
    minSections,
  });
  const navLabel = ariaLabel ?? texts.sections;
  const overview = mode === 'routes' ? ordered.find((s) => s.overview) : undefined;

  // ---- anchor: Scroll-Spy, Springen, Hash ----
  const [spyId, setSpyId] = useState<string | null>(ordered[0]?.id ?? null);
  const [openId, setOpenId] = useState<string | null>(() =>
    mode === 'anchor' && typeof window !== 'undefined' ? veitSectionFromHash(window.location.hash, sections) : null,
  );
  const pushedOpen = useRef(false);
  const stickyRef = useRef<HTMLDivElement>(null);
  const spyLock = useRef<{ id: string; until: number } | null>(null);
  const spyActive = mode === 'anchor' && (nav === 'side' || nav === 'tabs' || nav === 'select');
  // Effekte hängen an den ids, nicht an der Identität des Arrays (Hosts bauen `sections` oft bei jedem Rendern neu).
  const orderedRef = useRef(ordered);
  orderedRef.current = ordered;
  const idsKey = ordered.map((s) => s.id).join('\n');

  /** Lesekante (Viewport-y): unter der klebenden Leiste bzw. am oberen Rand des Scroll-Bereichs. */
  const readingLine = useCallback((): number => {
    const scroller = scrollParentOf(rootRef.current);
    const top = scroller ? scroller.getBoundingClientRect().top : 0;
    const bar = nav === 'tabs' || nav === 'select' ? stickyRef.current?.getBoundingClientRect().bottom : undefined;
    return Math.max(top, bar ?? top) + VEIT_SECTION_SPY_OFFSET_PX;
  }, [nav]);

  const sectionElement = useCallback(
    (id: string): HTMLElement | null =>
      rootRef.current?.querySelector<HTMLElement>(`#${typeof CSS !== 'undefined' ? CSS.escape(id) : id}`) ?? null,
    [],
  );

  const updateSpy = useCallback(() => {
    if (!spyActive) return;
    const lock = spyLock.current;
    if (lock && Date.now() < lock.until) {
      setSpyId(lock.id);
      return;
    }
    spyLock.current = null;
    const scroller = scrollParentOf(rootRef.current);
    const doc = document.scrollingElement ?? document.documentElement;
    const atEnd = scroller
      ? veitScrolledToEnd(scroller.scrollTop, scroller.clientHeight, scroller.scrollHeight)
      : veitScrolledToEnd(doc.scrollTop, window.innerHeight, doc.scrollHeight);
    const tops = orderedRef.current.flatMap((s) => {
      const element = sectionElement(s.id);
      return element ? [{ id: s.id, top: element.getBoundingClientRect().top }] : [];
    });
    const next = resolveVeitSectionSpy(tops, readingLine() + 1, atEnd);
    if (next) setSpyId(next);
  }, [spyActive, idsKey, sectionElement, readingLine]);

  useEffect(() => {
    if (!spyActive) return;
    let frame: number | null = null;
    const onScroll = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        updateSpy();
      });
    };
    updateSpy();
    // Capture: fängt das Scrollen jedes Vorfahren (Seite oder scrollender Rahmen) ohne ihn zu kennen.
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [spyActive, updateSpy]);

  const scrollToSection = useCallback(
    (id: string) => {
      const element = sectionElement(id);
      if (!element) return;
      const scroller = scrollParentOf(rootRef.current);
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      element.style.scrollMarginTop = `${Math.max(0, readingLine() - top)}px`;
      element.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      spyLock.current = { id, until: Date.now() + 900 };
      setSpyId(id);
      if (typeof window !== 'undefined') window.history.replaceState(window.history.state, '', `#${encodeURIComponent(id)}`);
      // Fokus für Tastatur und Screenreader auf den Abschnitt (ohne zweites Scrollen).
      if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1');
      element.focus({ preventScroll: true });
    },
    [sectionElement, readingLine],
  );

  // Hash beim Laden: breit/mittel dorthin springen (einmal, sobald die Stufe gemessen ist).
  const hashHandled = useRef(false);
  useIsoHashJump(mode === 'anchor' && nav !== 'hub' && nav !== 'none', hashHandled, () => {
    const id = veitSectionFromHash(window.location.hash, sections);
    if (id) scrollToSection(id);
  });

  // Hub (anchor): Browser-Zurück schließt den offenen Abschnitt.
  useEffect(() => {
    if (mode !== 'anchor') return;
    const onPop = () => {
      pushedOpen.current = false;
      setOpenId(veitSectionFromHash(window.location.hash, orderedRef.current));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [mode]);

  const openSection = (id: string) => {
    window.history.pushState(window.history.state, '', `#${encodeURIComponent(id)}`);
    pushedOpen.current = true;
    setOpenId(id);
    window.scrollTo?.({ top: 0 });
  };

  const switchOpenSection = (id: string) => {
    window.history.replaceState(window.history.state, '', `#${encodeURIComponent(id)}`);
    setOpenId(id);
  };

  const closeSection = () => {
    if (pushedOpen.current) {
      window.history.back();
      return;
    }
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', `${pathname}${search}`);
    setOpenId(null);
  };

  // ---- routes ----
  const go = (section: VeitSection, event?: MouseEvent) => {
    if (mode === 'anchor') {
      event?.preventDefault();
      if (nav === 'hub') openSection(section.id);
      else scrollToSection(section.id);
      return;
    }
    if (!section.path) return;
    if (event && !isPlainClick(event)) return;
    if (onNavigate) {
      event?.preventDefault();
      onNavigate(section.path, section.id);
    } else if (!event) {
      window.location.assign(section.path);
    }
  };

  const hrefOf = (section: VeitSection) => (mode === 'routes' ? section.path : `#${encodeURIComponent(section.id)}`);
  const currentId = mode === 'routes' ? (active ?? overview?.id ?? null) : spyId;

  // ---- Kompakt: Abschnitt als eigene Ansicht ----
  const subpageId =
    nav === 'hub' ? (mode === 'routes' ? (active != null && active !== overview?.id ? active : null) : openId) : null;
  const swipeable = ordered.filter((s) => !s.overview);
  const neighbors = veitSectionNeighbors(swipeable, subpageId);
  const swipeRef = useRef<HTMLDivElement>(null);
  const toNeighbor = (section: VeitSection | null) => {
    if (!section) return;
    if (mode === 'anchor') switchOpenSection(section.id);
    else go(section);
  };
  const { bind } = useVeitSwipe({
    ref: swipeRef,
    onPrev: () => toNeighbor(neighbors.prev),
    onNext: () => toNeighbor(neighbors.next),
    canPrev: subpageId != null && neighbors.prev != null,
    canNext: subpageId != null && neighbors.next != null,
  });
  const { className: swipeClass, ...swipeHandlers } = bind;

  const routeBack = mode === 'routes' ? (subBack ?? null) : null;
  const back = () => {
    if (mode === 'anchor') {
      closeSection();
      return;
    }
    const target = routeBack?.path ?? overview?.path ?? hubPath;
    if (target && onNavigate) onNavigate(target, overview?.id ?? '');
    else if (target) window.location.assign(target);
    else window.history.back();
  };

  // Zurück als Icon-Knopf vor dem Titel des ersten Panels im Abschnitt (spart die eigene Zeile darüber).
  const hubOwner = useMemo<{ current: string | null }>(() => ({ current: null }), [subpageId]);
  const backLabel = routeBack?.label ?? overview?.label ?? texts.backToOverview;
  const hubBack: VeitSectionBack | null =
    subpageId != null && routeBack == null
      ? {
          owner: hubOwner,
          button: (
            <VeitBackButton
              onBack={back}
              ariaLabel={texts.backToOverview}
              title={backLabel}
              icon={<ArrowLeft className="size-5 rtl:-scale-x-100" aria-hidden />}
              className="-ms-2 inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground pointer-coarse:size-11"
            />
          ),
        }
      : null;
  const [hubBackClaimed, setHubBackClaimed] = useState(false);
  useVeitIsomorphicLayoutEffect(() => {
    setHubBackClaimed(subpageId != null && hubOwner.current != null);
  });
  // Unterseite (`back`): Zurück in jeder Stufe als eigene Zeile über dem Inhalt (lädt der Inhalt nach, stünde ein Pfeil
  // im ersten Panel erst später fest).
  const routeBackRow =
    routeBack != null ? (
      <VeitBackButton
        onBack={back}
        ariaLabel={routeBack.label}
        label={routeBack.label}
        className="-ml-2 self-start rounded-lg px-2 py-1 text-sm text-primary hover:bg-muted"
      />
    ) : null;
  const routed = (node: ReactNode) =>
    routeBack != null ? (
      <>
        {routeBackRow}
        {node}
      </>
    ) : (
      node
    );

  // ---- Inhalt ----
  const content = useMemo(() => {
    if (mode !== 'anchor') return children;
    const danger = new Set(ordered.filter((s) => s.danger).map((s) => s.id));
    const items = Children.toArray(children);
    return [...items.filter((c) => !danger.has(childId(c) ?? '')), ...items.filter((c) => danger.has(childId(c) ?? ''))];
  }, [mode, children, ordered]);

  const sideNav = (
    <nav aria-label={navLabel} className="flex flex-col gap-4">
      {groups.map((group, index) => (
        <div key={`${group.group ?? ''}-${index}`} className={group.danger ? 'border-t border-border/60 pt-4' : ''}>
          {group.group ? (
            <p className="m-0 mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group.group}
            </p>
          ) : null}
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {group.items.map((section) => {
              const isActive = section.id === currentId;
              return (
                <li key={section.id}>
                  <a
                    href={hrefOf(section)}
                    aria-current={isActive ? (mode === 'routes' ? 'page' : 'location') : undefined}
                    className={linkClass(isActive, Boolean(section.danger))}
                    onClick={(event) => go(section, event)}
                  >
                    {section.icon != null ? (
                      <span className="inline-flex shrink-0" aria-hidden>
                        {section.icon}
                      </span>
                    ) : null}
                    <span className="min-w-0 flex-1 truncate">{section.label}</span>
                    {section.badge}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const hubList = (
    <nav aria-label={navLabel} className="flex flex-col gap-4">
      {groups.map((group, index) => {
        const items = group.items.filter((s) => !s.overview);
        if (items.length === 0) return null;
        return (
          <div key={`${group.group ?? ''}-${index}`} className="flex flex-col gap-2">
            {group.group ? (
              <h2 className="m-0 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.group}</h2>
            ) : null}
            <div className={`card p-2${group.danger ? ' border-destructive/45' : ''}`}>
              <VeitList>
                {items.map((section) => (
                  <VeitListItem
                    key={section.id}
                    title={<span className={section.danger ? 'text-destructive' : undefined}>{section.label}</span>}
                    meta={section.summary}
                    badge={section.badge}
                    leading={section.icon != null ? <SectionIcon icon={section.icon} danger={section.danger} /> : undefined}
                    trailing={<ChevronRight className="size-4 text-muted-foreground" aria-hidden />}
                    trailingPlacement="side"
                    link={<a href={hrefOf(section)} onClick={(event) => go(section, event)} />}
                  />
                ))}
              </VeitList>
            </div>
          </div>
        );
      })}
    </nav>
  );

  const root = `min-w-0 ${className}`.trim();

  if (nav === 'side') {
    return (
      <div ref={rootRef} className={root}>
        <div className="grid grid-cols-veit-section items-start gap-8">
          <aside className="sticky top-4 flex min-w-0 flex-col gap-4">
            {header}
            {sideNav}
            {asideExtra}
          </aside>
          <div className="flex min-w-0 flex-col gap-6">{routed(content)}</div>
        </div>
      </div>
    );
  }

  if (nav === 'tabs') {
    return (
      <div ref={rootRef} className={root}>
        <div ref={stickyRef} className="sticky top-0 z-10 bg-background">
          <VeitTabBar
            value={currentId ?? ''}
            items={ordered.map((s) => ({ id: s.id, label: s.label, icon: s.icon, badge: s.badge, href: hrefOf(s) }))}
            semantics="nav"
            ariaLabel={navLabel}
            locale={locale}
            onNavigate={(_href, id) => {
              const section = ordered.find((s) => s.id === id);
              if (section) go(section);
            }}
          />
        </div>
        <div className="mt-6 flex min-w-0 flex-col gap-6">
          {routed(content)}
          {asideExtra}
        </div>
      </div>
    );
  }

  if (nav === 'select') {
    return (
      <div ref={rootRef} className={root}>
        <div ref={stickyRef} className="sticky top-0 z-10 bg-background pb-3">
          <VeitSelect
            value={currentId ?? undefined}
            options={ordered.map((s) => ({ value: s.id, label: s.label }))}
            aria-label={texts.sectionSelect}
            onValueChange={(id) => {
              const section = ordered.find((s) => s.id === id);
              if (section) go(section);
            }}
          />
        </div>
        <div className="mt-3 flex min-w-0 flex-col gap-6">
          {routed(content)}
          {asideExtra}
        </div>
      </div>
    );
  }

  if (nav === 'hub') {
    if (subpageId == null) {
      return (
        <div ref={rootRef} className={`${root} flex flex-col ${veitPageGap('compact')}`}>
          {header}
          {hubList}
          {mode === 'routes' ? children : null}
          {asideExtra}
        </div>
      );
    }
    const section = ordered.find((s) => s.id === subpageId);
    const visible =
      mode === 'anchor'
        ? (content as ReactNode[]).filter((child) => childId(child) === subpageId)
        : children;
    return (
      <div ref={rootRef} className={`${root} overflow-x-clip`}>
        <div ref={swipeRef} {...swipeHandlers} className={`flex min-w-0 flex-col gap-4 ${swipeClass}`}>
          {/* Übernimmt kein Panel mit Titel den Knopf (erste Darstellung danach), steht er in eigener Zeile. */}
          {hubBackClaimed ? null : (
            <VeitBackButton
              onBack={back}
              ariaLabel={routeBack?.label ?? texts.backToOverview}
              label={backLabel}
              className="-ml-2 self-start rounded-lg px-2 py-1 text-sm text-primary hover:bg-muted"
            />
          )}
          <VeitSectionBackProvider value={hubBack}>{section == null && mode === 'anchor' ? null : visible}</VeitSectionBackProvider>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`${root} flex flex-col gap-6`}>
      {routed(content)}
      {asideExtra}
    </div>
  );
}

/** Führt `run` einmal aus, sobald `ready` wahr ist (nach dem Layout, damit die Stufe gemessen ist). */
function useIsoHashJump(ready: boolean, done: { current: boolean }, run: () => void) {
  const latest = useRef(run);
  latest.current = run;
  useVeitIsomorphicLayoutEffect(() => {
    if (!ready || done.current || typeof window === 'undefined') return;
    done.current = true;
    // Ein Bild warten: Kinder (z. B. nachgeladene Abschnitte) stehen dann an ihrem Platz.
    requestAnimationFrame(() => latest.current());
  }, [ready]);
}
