import { ChevronDown, ChevronUp, PanelTopClose, PanelTopOpen } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { useVeitContainerStage, VeitContainerStageProvider } from './useVeitContainerStage.js';
import { useVeitDockInset, VeitDockInsetProvider } from './VeitDockInset.js';
import { VEIT_ACTION_BAR_HEIGHT_VAR } from './VeitPageActionBar.js';
import { VeitDockPanel, type VeitDockStackEntry } from './VeitDockPanel.js';
import { VeitSurfaceContext, type VeitSurfaceContextValue } from './VeitSurfaceContext.js';
import { VeitTabBar, VeitTabPanel, type VeitTabBarItem } from './VeitTabBar.js';
import type { VeitDockSnap } from './veitDock.js';
import {
  clampVeitWorkspaceSplit,
  parseVeitWorkspaceSplit,
  resolveVeitWorkspaceLayout,
  VEIT_WORKSPACE_SPLIT_INITIAL,
  VEIT_WORKSPACE_SPLIT_MAX,
  VEIT_WORKSPACE_SPLIT_MIN,
  VEIT_WORKSPACE_SPLIT_STEP,
  veitWorkspaceStorageKey,
  veitWorkspaceTextsFor,
  type VeitWorkspaceDock,
  type VeitWorkspaceFooterIn,
  type VeitWorkspacePanelCompact,
  type VeitWorkspaceRegion,
  type VeitWorkspaceStageCompact,
  type VeitWorkspaceSurfaceMode,
  type VeitWorkspaceTexts,
} from './veitWorkspaceLogic.js';

/** Ein Panel des Arbeitsbereichs (`start` links, `end` rechts). Breiten und Rastpunkte sind fest. */
export type VeitWorkspacePanel = {
  /** Inhalt der Wurzel (ohne `stack`). */
  content?: ReactNode;
  /** Drill-in-Stapel (letzte Ebene sichtbar); `onBack` nimmt eine Ebene weg. */
  stack?: readonly VeitDockStackEntry[];
  onBack?: () => void;
  title?: ReactNode;
  /** Eine Zeile unter dem Titel (z. B. Ort), gekürzt; im Sheet- und Dock-Kopf. */
  meta?: ReactNode;
  actions?: ReactNode;
  /** Leiste unten im Panel (z. B. Speichern/Abbrechen des Element-Editors); bei `peek` ausgeblendet. */
  footer?: ReactNode;
  /** Sheet bei `peek`: Zusammenfassung unter dem Kopf. */
  peek?: ReactNode;
  /** Seitendock lässt sich zur schmalen Leiste einklappen. */
  collapsible?: boolean;
  /**
   * Eingeklappt (kontrolliert, nur mit `collapsible`), z. B. wenn der Host das Panel in einem Modus selbst einklappt.
   * Ohne: der Arbeitsbereich merkt es sich selbst.
   */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Form, wenn das Panel nicht angedockt ist: Sheet (Standard), inline unter der Fläche oder Reiter neben `mainTabs`. */
  compact?: VeitWorkspacePanelCompact;
  snapValue?: VeitDockSnap;
  onSnapChange?: (snap: VeitDockSnap) => void;
  /** Nur `end`: geöffnet (Standard `true`). Geschlossen dockt `start` allein. */
  open?: boolean;
  /** Schließen-Knopf; bei `end` auch die Wurzel-Ebene „zurück“, wenn `end` auf dem Stapel von `start` liegt. */
  onClose?: () => void;
  ariaLabel: string;
};

/** Verhalten der Fläche bei `surfaceMode="top"`. */
export type VeitWorkspaceStage = {
  /** Kompakt: `sticky` klebt oben (236 px), `static` scrollt mit (318 px), `strip` einklappbar zum Streifen, `hidden`. */
  compact?: VeitWorkspaceStageCompact;
  /** Nur `strip`: eingeklappt (kontrolliert, z. B. mit `useVeitWorkspaceStageState`). Ohne: intern, Start eingeklappt. */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Nur `sticky`: Knopf „Vergrößern“ in der Bühne. */
  expandable?: boolean;
  /** Merkt den Teiler zwischen Fläche und `main` (ab mittel) unter diesem Namen in `localStorage`. */
  split?: string;
};

export type VeitWorkspaceProps = {
  /** Die Fläche (meist `VeitStage` oder `VeitMap`). */
  surface?: ReactNode;
  /** `fill`: Fläche vollflächig, Panels schweben darüber (Karte); `top`: Fläche oben bzw. neben den Panels. */
  surfaceMode?: VeitWorkspaceSurfaceMode;
  /** Hauptbereich unter der Fläche (Bauplan, Inhalt). */
  main?: ReactNode;
  /** Reiter über `main`; Panels mit `compact: 'tabs'` hängen sich an. */
  mainTabs?: readonly VeitTabBarItem[];
  mainTab?: string;
  onMainTabChange?: (id: string) => void;
  /** `main` füllt die Höhe und scrollt nicht selbst (Zeichenfläche mit Gesten). */
  mainFill?: boolean;
  start?: VeitWorkspacePanel;
  end?: VeitWorkspacePanel;
  /** Leiste unten (z. B. `VeitPageActionBar`). */
  footer?: ReactNode;
  /** `page`: unter dem ganzen Arbeitsbereich; `end`: unten in der `end`-Spalte (ab mittel). */
  footerIn?: VeitWorkspaceFooterIn;
  /**
   * Schwebender Knopf unten am Ende der Mitte (z. B. die Primäraktion von `VeitToolShell`): über `safe-area`, einer
   * klebenden Aktionsleiste und dem Sheet bei `peek` (`useVeitDockInset`), nie über einem Seitendock.
   */
  floating?: ReactNode;
  stage?: VeitWorkspaceStage;
  locale?: string;
  texts?: Partial<VeitWorkspaceTexts>;
  className?: string;
};

const REGION_TAB_PREFIX = '__veit-workspace-';

function readStorage(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Speicher voll oder gesperrt: dann eben nur für diese Sitzung.
  }
}

/**
 * Gemerkter Zustand der einklappbaren Bühne (`stage.compact: 'strip'`) für einen Arbeitsbereich, z. B. Brass:
 * eingeklappt, „3D“ in der Werkzeugleiste blendet sie ein, die Wahl bleibt (`localStorage`).
 * `const stageState = useVeitWorkspaceStageState('brass-werkbank'); <VeitWorkspace stage={{ compact: 'strip', ...stageState }} />`
 */
export function useVeitWorkspaceStageState(
  id: string,
  initialCollapsed = true,
): { collapsed: boolean; onCollapsedChange: (collapsed: boolean) => void } {
  const key = veitWorkspaceStorageKey(id, 'stage');
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    const raw = readStorage(key);
    return raw == null ? initialCollapsed : raw === 'collapsed';
  });
  const onCollapsedChange = useCallback(
    (next: boolean) => {
      setCollapsed(next);
      writeStorage(key, next ? 'collapsed' : 'open');
    },
    [key],
  );
  return { collapsed, onCollapsedChange };
}

function panelEntries(region: VeitWorkspaceRegion, panel: VeitWorkspacePanel): readonly VeitDockStackEntry[] {
  if (panel.stack && panel.stack.length > 0) return panel.stack;
  return [{ id: region, title: panel.title, meta: panel.meta, content: panel.content, actions: panel.actions, peek: panel.peek, footer: panel.footer }];
}

/**
 * Layout des Inhalts einer Arbeitsseite: Fläche (Karte, Bühne) + Hauptbereich + Panels `start`/`end` + Fußleiste.
 * Gemessen am Container: **kompakt** eine Spalte, Panels zusammen in einem Sheet (bzw. inline/als Reiter);
 * **mittel** ein Panel angedockt (bevorzugt `end`), das andere als Stapel darin; **breit** `start` links und `end`
 * rechts. Panelbreiten, Rastpunkte und Bühnenhöhen sind fest (Grundregel 6).
 */
export function VeitWorkspace({
  surface,
  surfaceMode = 'fill',
  main,
  mainTabs,
  mainTab,
  onMainTabChange,
  mainFill = false,
  start,
  end,
  footer,
  footerIn = 'page',
  floating,
  stage: stageOptions,
  locale,
  texts: textsProp,
  className = '',
}: VeitWorkspaceProps) {
  const t = { ...veitWorkspaceTextsFor(locale), ...textsProp };
  const rootRef = useRef<HTMLDivElement>(null);
  const stage = useVeitContainerStage(rootRef);
  const hasSurface = surface != null && surface !== false;
  const hasMain = main != null && main !== false;
  const endOpen = end != null && (end.open ?? true);

  const layout = resolveVeitWorkspaceLayout({
    stage,
    surfaceMode,
    hasSurface,
    hasMain,
    hasMainTabs: (mainTabs?.length ?? 0) > 0,
    mainFill,
    start: start ? { compact: start.compact ?? 'sheet', collapsible: Boolean(start.collapsible) } : null,
    end: end ? { compact: end.compact ?? 'sheet', collapsible: Boolean(end.collapsible), open: endOpen } : null,
    footerIn,
  });

  // Eingeklappte Seitendocks merken sich der Arbeitsbereich (überlebt den Wechsel der Stufe).
  const [collapsedStart, setCollapsedStart] = useState(false);
  const [collapsedEnd, setCollapsedEnd] = useState(false);

  // Bühne kompakt: Streifen (eingeklappt) bzw. vergrößert.
  const stageCompact: VeitWorkspaceStageCompact = stageOptions?.compact ?? 'sticky';
  const [collapsedInner, setCollapsedInner] = useState(true);
  const stripCollapsed = stageOptions?.collapsed ?? collapsedInner;
  const setStripCollapsed = (next: boolean) => {
    if (stageOptions?.collapsed == null) setCollapsedInner(next);
    stageOptions?.onCollapsedChange?.(next);
  };
  const [expanded, setExpanded] = useState(false);

  // Teiler Fläche/main (ab mittel), gemerkt unter `stage.split`.
  const splitKey = stageOptions?.split ? veitWorkspaceStorageKey(stageOptions.split, 'split') : null;
  const [split, setSplit] = useState(VEIT_WORKSPACE_SPLIT_INITIAL);
  useEffect(() => {
    if (splitKey) setSplit(parseVeitWorkspaceSplit(readStorage(splitKey)));
  }, [splitKey]);
  const commitSplit = useCallback(
    (ratio: number) => {
      const next = clampVeitWorkspaceSplit(ratio);
      setSplit(next);
      if (splitKey) writeStorage(splitKey, next.toFixed(3));
    },
    [splitKey],
  );

  // Reiter: Host-Reiter + Panels mit `compact: 'tabs'`.
  const [regionTab, setRegionTab] = useState<VeitWorkspaceRegion | null>(null);
  const activeRegionTab = regionTab != null && layout.tabs.includes(regionTab) ? regionTab : null;
  const panelId = useId();
  const tabItems = useMemo<VeitTabBarItem[]>(() => {
    const items: VeitTabBarItem[] = [...(mainTabs ?? [])];
    for (const region of layout.tabs) {
      const panel = region === 'start' ? start : end;
      if (panel) items.push({ id: `${REGION_TAB_PREFIX}${region}`, label: panel.title ?? panel.ariaLabel });
    }
    return items;
  }, [mainTabs, layout.tabs, start, end]);
  const tabValue = activeRegionTab ? `${REGION_TAB_PREFIX}${activeRegionTab}` : (mainTab ?? mainTabs?.[0]?.id ?? '');
  const onTab = (id: string) => {
    if (id.startsWith(REGION_TAB_PREFIX)) {
      setRegionTab(id.slice(REGION_TAB_PREFIX.length) as VeitWorkspaceRegion);
      return;
    }
    setRegionTab(null);
    onMainTabChange?.(id);
  };

  const surfaceContext = useMemo<VeitSurfaceContextValue | null>(
    () =>
      stage === 'compact' && !layout.overlay && stageCompact === 'sticky' && stageOptions?.expandable
        ? { expand: { expanded, toggle: () => setExpanded((v) => !v), label: expanded ? t.shrinkStage : t.expandStage } }
        : null,
    [stage, layout.overlay, stageCompact, stageOptions?.expandable, expanded, t.shrinkStage, t.expandStage],
  );

  const renderDock = (dock: VeitWorkspaceDock) => {
    const panels = dock.parts.map((region) => ({ region, panel: (region === 'start' ? start : end) as VeitWorkspacePanel }));
    const entries: VeitDockStackEntry[] = [];
    const owner: VeitWorkspaceRegion[] = [];
    panels.forEach(({ region, panel }, index) => {
      const list = panelEntries(region, panel);
      list.forEach((entry, i) => {
        // Root von `end` auf dem Stapel von `start`: Zurück führt zu `start` (Beschriftung = dessen Titel).
        const prev = panels[index - 1]?.panel;
        const back = i === 0 && index > 0 && entry.back == null && typeof prev?.title === 'string' ? prev.title : entry.back;
        entries.push({ ...entry, back });
        owner.push(region);
      });
    });
    const topRegion = owner[owner.length - 1] ?? 'start';
    const topPanel = topRegion === 'start' ? start : end;
    const ownDepth = topPanel ? panelEntries(topRegion, topPanel).length : 1;
    const onBack = () => {
      if (topPanel == null) return;
      if (ownDepth > 1) topPanel.onBack?.();
      else topPanel.onClose?.();
    };
    const lead = panels[panels.length - 1]?.panel;
    const own = dock.key === 'start' ? start : dock.key === 'end' ? end : undefined;
    const collapsed = own?.collapsed ?? (dock.key === 'start' ? collapsedStart : dock.key === 'end' ? collapsedEnd : false);
    const setCollapsed = (next: boolean) => {
      if (own?.collapsed == null) (dock.key === 'start' ? setCollapsedStart : setCollapsedEnd)(next);
      own?.onCollapsedChange?.(next);
    };
    return (
      <VeitDockPanel
        key={dock.key}
        placement={dock.placement}
        side={dock.side}
        stack={entries}
        onBack={entries.length > 1 ? onBack : undefined}
        snapValue={lead?.snapValue}
        onSnapChange={lead?.onSnapChange}
        collapsible={dock.collapsible}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        onClose={dock.parts.length === 1 ? lead?.onClose : undefined}
        footer={layout.footerInEnd && dock.parts.includes('end') ? footer : undefined}
        overlay={layout.overlay}
        ariaLabel={lead?.ariaLabel ?? ''}
        locale={locale}
      />
    );
  };

  const sheetDocks = layout.docks.filter((d) => d.placement === 'sheet');
  const startDocks = layout.docks.filter((d) => d.placement === 'side' && d.side === 'start');
  const endDocks = layout.docks.filter((d) => d.placement === 'side' && d.side === 'end');

  /** Reiterzeile; `end` steht rechts daneben (kompakt der Umschalter der einklappbaren Bühne). */
  const tabsRow = (end?: ReactNode) => {
    if (tabItems.length === 0) return null;
    const bar = (
      <VeitTabBar
        value={tabValue}
        items={tabItems}
        onChange={onTab}
        overflow="scroll"
        panelId={panelId}
        ariaLabel={t.tabs}
        locale={locale}
      />
    );
    return end == null ? (
      <div className="shrink-0 border-b border-border bg-background px-2">{bar}</div>
    ) : (
      <div className="flex shrink-0 items-center gap-1 border-b border-border bg-background px-2">
        <div className="min-w-0 flex-1">{bar}</div>
        {end}
      </div>
    );
  };
  const tabs = tabsRow();
  const regionPanel = activeRegionTab ? (activeRegionTab === 'start' ? start : end) : null;
  // Panel als Reiter: gleicher Innenabstand wie im VeitDockPanel und inline, damit Panels in jeder Form gleich aussehen.
  const mainBody = regionPanel ? (
    <div className="min-w-0 px-4 pb-4 pt-3">{panelEntries(activeRegionTab as VeitWorkspaceRegion, regionPanel).at(-1)?.content}</div>
  ) : (
    main
  );
  const mainNode =
    tabItems.length > 0 ? (
      // Eine Zeichenfläche (`mainFill`) wertet Gesten selbst aus: dort kein Wischen zum Nachbarreiter (und keine
      // innere Wisch-Hülle, die die Höhe nicht weitergibt).
      <VeitTabPanel
        id={panelId}
        value={tabValue}
        items={mainFill && !regionPanel ? undefined : tabItems}
        onChange={onTab}
        className={mainFill && !regionPanel ? 'flex min-h-0 flex-1 flex-col' : ''}
      >
        {mainBody}
      </VeitTabPanel>
    ) : (
      mainBody
    );

  const inlinePanels = layout.inline.map((region) => {
    const panel = region === 'start' ? start : end;
    if (!panel) return null;
    const entries = panelEntries(region, panel);
    const top = entries[entries.length - 1];
    return (
      <section key={region} aria-label={panel.ariaLabel} className="min-w-0">
        {top?.title != null ? (
          <div className="flex min-h-11 items-center gap-2 border-b border-border px-4 py-1">
            {top.meta != null ? (
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-semibold text-foreground">{top.title}</h2>
                <div className="truncate text-xs text-muted-foreground">{top.meta}</div>
              </div>
            ) : (
              <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-foreground">{top.title}</h2>
            )}
            {top.actions ? <div className="flex shrink-0 items-center gap-1">{top.actions}</div> : null}
          </div>
        ) : top?.actions != null ? (
          // Ohne Titel kein Kopf: die Aktionen stehen rechts über dem Inhalt, ohne Trennlinie und Überschrift.
          <div className="flex justify-end gap-1 px-4 pt-2">{top.actions}</div>
        ) : null}
        {/* Gleicher Innenabstand wie im VeitDockPanel, damit Panels in jeder Form gleich aussehen. */}
        <div className={`min-w-0 px-4 pb-4 ${top?.title == null && top?.actions != null ? 'pt-2' : 'pt-3'}`}>{top?.content}</div>
      </section>
    );
  });

  let center: ReactNode;
  if (stage === 'compact' && !layout.overlay) {
    // Eine Spalte: Fläche oben (je nach `stage.compact`), darunter inline-Panels, Reiter, main.
    const showSurface = hasSurface && stageCompact !== 'hidden';
    // Einklappbare Bühne: mit Reitern ein Icon-Knopf rechts in der Reiterzeile, sonst eine flache Leiste (32 px, bei
    // grobem Zeiger 44 px).
    const stripInTabs = showSurface && stageCompact === 'strip' && tabItems.length > 0;
    const stripLabel = stripCollapsed ? t.showStage : t.hideStage;
    const stripToggle = stripInTabs ? (
      <button
        type="button"
        aria-expanded={!stripCollapsed}
        aria-label={stripLabel}
        title={stripLabel}
        onClick={() => setStripCollapsed(!stripCollapsed)}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
      >
        {stripCollapsed ? <PanelTopOpen className="size-5" aria-hidden /> : <PanelTopClose className="size-5" aria-hidden />}
      </button>
    ) : null;
    const strip =
      showSurface && stageCompact === 'strip' && !stripInTabs ? (
        <button
          type="button"
          aria-expanded={!stripCollapsed}
          onClick={() => setStripCollapsed(!stripCollapsed)}
          className="flex h-8 w-full shrink-0 items-center justify-center gap-2 border-b border-stage-line bg-stage text-sm font-medium text-stage-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:h-stage-strip"
        >
          {stripCollapsed ? <ChevronDown className="size-4" aria-hidden /> : <ChevronUp className="size-4" aria-hidden />}
          {stripLabel}
        </button>
      ) : null;
    const compactTabs = stripInTabs ? tabsRow(stripToggle) : tabs;
    // Die Fläche oben reicht nicht bis zum Sheet: eigener, leerer Inset-Bereich (main darunter sieht das Sheet).
    const isolated = <VeitDockInsetProvider>{surface}</VeitDockInsetProvider>;
    const fixedSurface =
      showSurface && stageCompact === 'strip' ? (
        <>
          {!stripCollapsed ? <div className="relative h-1/3 shrink-0 overflow-hidden">{isolated}</div> : null}
          {strip}
        </>
      ) : null;
    const flowSurface =
      showSurface && stageCompact !== 'strip' ? (
        <div
          className={`relative shrink-0 overflow-hidden ${
            stageCompact === 'sticky'
              ? `sticky top-0 z-10 ${expanded ? 'h-stage-expanded' : 'h-stage-sticky'} motion-safe:transition-all`
              : 'h-stage-static'
          }`}
        >
          {isolated}
        </div>
      ) : null;
    center = mainFill ? (
      <div className="flex min-h-0 flex-1 flex-col">
        {fixedSurface}
        {flowSurface}
        {compactTabs}
        <div className="relative flex min-h-0 flex-1 flex-col">{mainNode}</div>
      </div>
    ) : (
      <div className="flex min-h-0 flex-1 flex-col">
        {fixedSurface}
        <div className="veit-scroll min-h-0 flex-1 overflow-y-auto">
          {flowSurface}
          {inlinePanels}
          {compactTabs ? <div className="sticky top-0 z-10">{compactTabs}</div> : null}
          {mainNode}
        </div>
      </div>
    );
  } else if (layout.overlay) {
    center = <div className="absolute inset-0">{surface}</div>;
  } else if (layout.split) {
    center = (
      <SplitCenter
        surface={surface}
        ratio={split}
        onRatio={commitSplit}
        label={t.resize}
        tabs={tabs}
        main={mainNode}
        mainFill={mainFill}
      />
    );
  } else if (hasSurface) {
    center = <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">{surface}</div>;
  } else {
    center = (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {tabs}
        <div className={mainFill ? 'relative flex min-h-0 flex-1 flex-col' : 'veit-scroll min-h-0 flex-1 overflow-y-auto'}>{mainNode}</div>
      </div>
    );
  }

  const floatingNode = floating != null && floating !== false ? <VeitWorkspaceFloating>{floating}</VeitWorkspaceFloating> : null;
  // Die eigene Fußleiste steht unter bzw. neben der Mitte, nie über ihr: Fläche und schwebender Knopf rechnen dann
  // nicht mit der Höhe einer klebenden Aktionsleiste (`--veit-action-bar-h` setzt die Leiste an <html>).
  const bodyStyle = footer != null && footer !== false ? ({ [VEIT_ACTION_BAR_HEIGHT_VAR]: '0px' } as CSSProperties) : undefined;

  return (
    <VeitContainerStageProvider stage={stage}>
      <VeitDockInsetProvider>
        <VeitSurfaceContext.Provider value={surfaceContext}>
          <div ref={rootRef} data-stage={stage} className={`relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden ${className}`.trim()}>
            <div className="relative flex min-h-0 flex-1" style={bodyStyle}>
              {layout.overlay ? (
                <>
                  {center}
                  {floatingNode}
                  {startDocks.map(renderDock)}
                  {endDocks.map(renderDock)}
                </>
              ) : (
                <>
                  {startDocks.map(renderDock)}
                  <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                    {center}
                    {floatingNode}
                  </div>
                  {endDocks.map(renderDock)}
                </>
              )}
              {sheetDocks.map(renderDock)}
            </div>
            {footer && !layout.footerInEnd ? <div className="shrink-0">{footer}</div> : null}
          </div>
        </VeitSurfaceContext.Provider>
      </VeitDockInsetProvider>
    </VeitContainerStageProvider>
  );
}

/**
 * Platz des schwebenden Knopfs: unten am Ende, rückt um den verdeckten Rand (Sheet bei `peek`, schwebende Docks), um
 * `safe-area` und eine klebende Aktionsleiste ein. Liegt unter dem Sheet (z-20 < z-30), wenn es weiter aufgezogen wird.
 */
function VeitWorkspaceFloating({ children }: { children: ReactNode }) {
  const inset = useVeitDockInset();
  const style: CSSProperties = {
    insetInlineEnd: `calc(var(--veit-overlay-inset) + env(safe-area-inset-right, 0px) + ${inset.right}px)`,
    bottom: `calc(var(--veit-overlay-inset) + env(safe-area-inset-bottom, 0px) + var(${VEIT_ACTION_BAR_HEIGHT_VAR}, 0px) + ${inset.bottom}px)`,
  };
  return (
    <div className="pointer-events-none absolute z-20 flex" style={style} data-veit-workspace-floating="">
      <div className="pointer-events-auto">{children}</div>
    </div>
  );
}

function SplitCenter({
  surface,
  ratio,
  onRatio,
  label,
  tabs,
  main,
  mainFill,
}: {
  surface: ReactNode;
  ratio: number;
  onRatio: (ratio: number) => void;
  label: string;
  tabs: ReactNode;
  main: ReactNode;
  mainFill: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<number | null>(null);
  const shown = live ?? ratio;
  const dragging = useRef<number | null>(null);

  const ratioAt = (clientY: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return ratio;
    return clampVeitWorkspaceSplit((clientY - rect.top) / rect.height);
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragging.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setLive(ratioAt(e.clientY));
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== e.pointerId) return;
    setLive(ratioAt(e.clientY));
  };
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== e.pointerId) return;
    dragging.current = null;
    onRatio(ratioAt(e.clientY));
    setLive(null);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') onRatio(ratio - VEIT_WORKSPACE_SPLIT_STEP);
    else if (e.key === 'ArrowDown') onRatio(ratio + VEIT_WORKSPACE_SPLIT_STEP);
    else if (e.key === 'Home') onRatio(0);
    else if (e.key === 'End') onRatio(1);
    else return;
    e.preventDefault();
  };

  return (
    <div ref={ref} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="relative min-h-0 shrink-0 overflow-hidden" style={{ height: `${(shown * 100).toFixed(2)}%` }}>
        {surface}
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={label}
        aria-valuemin={Math.round(VEIT_WORKSPACE_SPLIT_MIN * 100)}
        aria-valuemax={Math.round(VEIT_WORKSPACE_SPLIT_MAX * 100)}
        aria-valuenow={Math.round(shown * 100)}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        className="group flex h-3 shrink-0 cursor-row-resize touch-none items-center justify-center border-y border-border bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:h-5"
      >
        <span className="h-1 w-10 rounded-full bg-muted-foreground/40 group-hover:bg-muted-foreground/70" aria-hidden />
      </div>
      {tabs}
      <div className={mainFill ? 'relative flex min-h-0 flex-1 flex-col' : 'veit-scroll min-h-0 flex-1 overflow-y-auto'}>{main}</div>
    </div>
  );
}
