import { useVeitHistoryDepth } from '@veit/react-dialog';
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { useVeitContainerStage } from './useVeitContainerStage.js';
import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { VeitButton } from './VeitButton.js';
import { useVeitDockInsetReport } from './VeitDockInset.js';
import { VeitIconButton } from './VeitIconButton.js';
import { VeitScrollArea } from './VeitScrollArea.js';
import {
  clampVeitDockHeight,
  resolveVeitDockRelease,
  VEIT_DOCK_DRAG_SLOP_PX,
  VEIT_DOCK_SNAP_INITIAL,
  VEIT_DOCK_SNAP_MS,
  VEIT_DOCK_SNAPS,
  sameVeitDockInset,
  veitDockInsetFor,
  veitDockSnapCycle,
  veitDockSnapForKey,
  veitDockSnapHeights,
  veitDockTextsFor,
  type VeitDockInset,
  type VeitDockPlacement,
  type VeitDockSide,
  type VeitDockSnap,
  type VeitDockSnapHeights,
  type VeitDockTexts,
} from './veitDock.js';

/** Eine Ebene im Drill-in-Stapel. */
export type VeitDockStackEntry = {
  id: string;
  title?: ReactNode;
  /** Eine Zeile unter dem Titel im Kopf (z. B. Ort), gekürzt; kein eigener Block im Inhalt nötig. */
  meta?: ReactNode;
  content: ReactNode;
  /** Beschriftung des Zurück-Knopfs dieser Ebene (z. B. „Meine Tracker“); Standard „Zurück“. */
  back?: string;
  /** Aktionen im Kopf dieser Ebene. */
  actions?: ReactNode;
  /** Inhalt des Sheets bei `peek` für diese Ebene. */
  peek?: ReactNode;
  /** Leiste unten für diese Ebene (z. B. Speichern/Abbrechen eines Editors); ersetzt `footer` des Panels. */
  footer?: ReactNode;
};

export type VeitDockPanelProps = {
  /** `side`: Seitendock über die volle Höhe; `sheet`: nicht-modales Sheet unten mit Rastpunkten. */
  placement?: VeitDockPlacement;
  /** Seite des Seitendocks (Schreibrichtung). */
  side?: VeitDockSide;
  title?: ReactNode;
  /** Aktionen im Kopf (rechts). */
  actions?: ReactNode;
  /** Inhalt der Wurzel, wenn kein `stack` gesetzt ist. */
  children?: ReactNode;
  /** Drill-in: letzte Ebene ist sichtbar; Zurück-Knopf und Browser-Zurück rufen `onBack`. */
  stack?: readonly VeitDockStackEntry[];
  /** Eine Ebene zurück (der Host nimmt die oberste Ebene vom Stapel). */
  onBack?: () => void;
  /** Sheet bei `peek`: kurzer Inhalt unter dem Kopf (Zusammenfassung). Ohne: Anfang des Inhalts. */
  peek?: ReactNode;
  /** Rastpunkt des Sheets (kontrolliert); ohne: intern, Start `peek`. */
  snapValue?: VeitDockSnap;
  onSnapChange?: (snap: VeitDockSnap) => void;
  /** Seitendock lässt sich zur schmalen Leiste einklappen. */
  collapsible?: boolean;
  /** Eingeklappt (kontrolliert); ohne: intern. */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Schließen-Knopf im Kopf. */
  onClose?: () => void;
  /** Leiste unten im Panel (z. B. `VeitPageActionBar`). */
  footer?: ReactNode;
  /**
   * Seitendock liegt über einer Fläche (Karte): schwebend mit Randabstand statt daneben, und meldet den verdeckten
   * Rand an `VeitDockInsetProvider`. Setzt `VeitWorkspace`. Ein Sheet liegt immer über dem Inhalt und meldet immer.
   */
  overlay?: boolean;
  /** Browser-Zurück geht eine Ebene im `stack` zurück. Standard an. */
  history?: boolean;
  /** Immer nicht-modal (kein Backdrop, Fläche bleibt bedienbar). */
  modal?: false;
  /** Gezogen wird nur an Griff und Kopf; Gesten im Inhalt (Regler, Karten) bleiben frei. */
  dragFrom?: 'handle';
  ariaLabel: string;
  locale?: string;
  texts?: Partial<VeitDockTexts>;
  className?: string;
};

const INTERACTIVE = 'button, a, input, select, textarea, [role="slider"], [contenteditable="true"]';

function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduce(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return reduce;
}

/**
 * Panel für Flächen (Karte, 3D-Bühne, Editor): Seitendock über die volle Höhe (einklappbar zur Leiste) oder
 * nicht-modales Sheet mit den festen Rastpunkten peek/half/full. Gezogen wird nur an Griff und Kopf, Pfeiltasten am
 * Griff wechseln den Rastpunkt. `stack` ist ein Drill-in mit Zurück; Browser-Zurück geht eine Ebene zurück. Breiten und
 * Rastpunkte sind fest (Grundregel 6). Die Form wählt normalerweise `VeitWorkspace`.
 */
export function VeitDockPanel({
  placement = 'side',
  side = 'start',
  title,
  actions,
  children,
  stack,
  onBack,
  peek,
  snapValue,
  onSnapChange,
  collapsible = false,
  collapsed: collapsedProp,
  onCollapsedChange,
  onClose,
  footer,
  overlay = false,
  history = true,
  ariaLabel,
  locale,
  texts: textsProp,
  className = '',
}: VeitDockPanelProps) {
  const t = { ...veitDockTextsFor(locale), ...textsProp };
  const stage = useVeitContainerStage();
  const titleId = useId();

  const entries = stack ?? [];
  const depth = Math.max(0, entries.length - 1);
  const top = entries[entries.length - 1];
  const shownTitle = top?.title ?? title;
  const shownMeta = top?.meta != null && top.meta !== false && top.meta !== '' ? top.meta : null;
  const shownActions = top ? (top.actions ?? (depth === 0 ? actions : null)) : actions;
  const shownPeek = top ? (top.peek ?? (depth === 0 ? peek : undefined)) : peek;
  const shownFooter = top?.footer ?? footer;
  const sideHead =
    (shownTitle != null && shownTitle !== false && shownTitle !== '') ||
    Boolean(shownActions) ||
    (depth > 0 && onBack != null) ||
    Boolean(collapsible) ||
    onClose != null;
  // Innenabstand wie die peek-Zusammenfassung (px-4), fest im Panel statt in jedem Host.
  const content = <div className="min-w-0 px-4 pb-4 pt-3">{top ? top.content : children}</div>;

  useVeitHistoryDepth(depth, onBack, history);

  const [snapInner, setSnapInner] = useState<VeitDockSnap>(VEIT_DOCK_SNAP_INITIAL);
  const snap = snapValue ?? snapInner;
  const setSnap = useCallback(
    (next: VeitDockSnap) => {
      if (snapValue == null) setSnapInner(next);
      if (next !== snap) onSnapChange?.(next);
    },
    [snapValue, snap, onSnapChange],
  );

  const [collapsedInner, setCollapsedInner] = useState(false);
  const collapsed = collapsible && placement === 'side' && (collapsedProp ?? collapsedInner);
  const setCollapsed = (next: boolean) => {
    if (collapsedProp == null) setCollapsedInner(next);
    onCollapsedChange?.(next);
  };

  const rootRef = useRef<HTMLElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const peekRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  // Fokus nach Drill-in/Zurück auf den Titel, wenn er im Panel war (Screenreader hören die neue Ebene).
  const lastDepth = useRef(depth);
  useEffect(() => {
    if (lastDepth.current === depth) return;
    lastDepth.current = depth;
    const root = rootRef.current;
    if (root != null && typeof document !== 'undefined' && root.contains(document.activeElement)) {
      titleRef.current?.focus();
    }
  }, [depth]);

  const isSheet = placement === 'sheet';
  const reduceMotion = useReducedMotion();
  const [heights, setHeights] = useState<VeitDockSnapHeights | null>(null);
  const heightsRef = useRef<VeitDockSnapHeights | null>(null);
  heightsRef.current = heights;
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const [dragging, setDragging] = useState(false);
  const [sideInset, setSideInset] = useState<VeitDockInset | null>(null);

  // Sheet: Höhe der Fläche und natürliche Höhe von Kopf + peek messen → Rastpunkte.
  useVeitIsomorphicLayoutEffect(() => {
    if (!isSheet) {
      setHeights(null);
      return;
    }
    const root = rootRef.current;
    const parent = root?.parentElement;
    if (root == null || parent == null || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const head = headRef.current?.offsetHeight ?? 0;
      const peekHeight = peekRef.current?.scrollHeight ?? 0;
      const next = veitDockSnapHeights(parent.clientHeight, head + peekHeight);
      setHeights((prev) => (prev && prev.peek === next.peek && prev.half === next.half && prev.full === next.full ? prev : next));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(parent);
    if (headRef.current) ro.observe(headRef.current);
    if (peekRef.current) ro.observe(peekRef.current);
    return () => ro.disconnect();
  }, [isSheet, shownPeek != null, depth]);

  const applyHeight = useCallback(
    (target: VeitDockSnap, animate: boolean) => {
      const el = rootRef.current;
      const h = heightsRef.current;
      if (el == null || h == null) return;
      el.style.transition = animate && !reduceMotion ? `height ${VEIT_DOCK_SNAP_MS}ms cubic-bezier(0.32, 0.72, 0, 1)` : 'none';
      el.style.height = `${h[target]}px`;
    },
    [reduceMotion],
  );

  const firstApply = useRef(true);
  useVeitIsomorphicLayoutEffect(() => {
    if (!isSheet) {
      const el = rootRef.current;
      if (el) {
        el.style.height = '';
        el.style.transition = '';
      }
      firstApply.current = true;
      return;
    }
    if (heights == null) return;
    applyHeight(snap, !firstApply.current);
    firstApply.current = false;
  }, [isSheet, heights, snap, applyHeight]);

  // Seitendock über einer Fläche: belegte Breite (mit Randabstand) messen, physisch links oder rechts.
  useVeitIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (isSheet || !overlay || root == null || typeof ResizeObserver === 'undefined') {
      setSideInset(null);
      return;
    }
    const update = () => {
      const parentWidth = (root.offsetParent as HTMLElement | null)?.clientWidth ?? 0;
      const left = root.offsetLeft;
      const right = parentWidth - (root.offsetLeft + root.offsetWidth);
      const next =
        left <= right
          ? veitDockInsetFor({ placement: 'side', side: 'start', extent: left + root.offsetWidth })
          : veitDockInsetFor({ placement: 'side', side: 'end', extent: right + root.offsetWidth });
      setSideInset((prev) => (prev && sameVeitDockInset(prev, next) ? prev : next));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(root);
    if (root.parentElement) ro.observe(root.parentElement);
    return () => ro.disconnect();
  }, [isSheet, overlay, collapsed, side, stage]);

  // Ein Sheet verdeckt immer den unteren Rand; ein Seitendock nur, wenn es über der Fläche schwebt.
  const reported: VeitDockInset | null = isSheet
    ? heights != null
      ? veitDockInsetFor({ placement: 'sheet', side, extent: heights[snap] })
      : null
    : overlay
      ? sideInset
      : null;
  useVeitDockInsetReport(reported);

  // Ziehen am Kopf (Pointer Events, nur Griff und Kopf; der Inhalt behält seine Gesten).
  const drag = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
    height: number;
    active: boolean;
    lastY: number;
    lastT: number;
    velocity: number;
  } | null>(null);
  const suppressClick = useRef(false);

  // Nach dem Anfassen am Kopf laufen Bewegung und Loslassen über `window`: der Finger verlässt den Kopf sofort, und
  // ein Pointer-Capture am Kopf würde Klicks auf Knöpfe im Kopf schlucken.
  const finish = useRef<(e: globalThis.PointerEvent, cancelled: boolean) => void>(() => undefined);
  finish.current = (e, cancelled) => {
    const d = drag.current;
    if (d == null || d.pointerId !== e.pointerId) return;
    drag.current = null;
    if (!d.active) return;
    setDragging(false);
    suppressClick.current = true;
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    const h = heightsRef.current;
    if (h == null) return;
    // Lange Pause vor dem Loslassen = kein Wurf.
    const velocity = cancelled || e.timeStamp - d.lastT > 80 ? 0 : d.velocity;
    const next = resolveVeitDockRelease(h, d.height, velocity, snapRef.current);
    applyHeight(next, true);
    setSnap(next);
  };

  const onMove = useCallback((e: globalThis.PointerEvent) => {
    const d = drag.current;
    const h = heightsRef.current;
    const el = rootRef.current;
    if (d == null || d.pointerId !== e.pointerId || h == null || el == null) return;
    const dy = e.clientY - d.startY;
    if (!d.active) {
      if (Math.abs(dy) < VEIT_DOCK_DRAG_SLOP_PX) return;
      d.active = true;
      setDragging(true);
    }
    if (e.cancelable) e.preventDefault();
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.velocity = -(e.clientY - d.lastY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    d.height = clampVeitDockHeight(h, d.startHeight - dy);
    el.style.transition = 'none';
    el.style.height = `${d.height}px`;
  }, []);

  const detach = useRef<() => void>(() => undefined);
  useEffect(() => () => detach.current(), []);

  const onHeadPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!isSheet || e.button !== 0 || heights == null || drag.current != null) return;
    const el = rootRef.current;
    if (el == null) return;
    const height = el.getBoundingClientRect().height;
    drag.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startHeight: height,
      height,
      active: false,
      lastY: e.clientY,
      lastT: e.timeStamp,
      velocity: 0,
    };
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      detach.current();
      finish.current(ev, ev.type === 'pointercancel');
    };
    detach.current();
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    detach.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      detach.current = () => undefined;
    };
  };

  const onHeadClickCapture = (e: MouseEvent) => {
    if (suppressClick.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClick.current = false;
    }
  };

  const onHeadClick = (e: MouseEvent<HTMLDivElement>) => {
    // Tippen auf freie Stellen des Kopfs (nicht auf Knöpfe) öffnet ein eingeklapptes Sheet.
    if (!isSheet || snap !== 'peek') return;
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
    setSnap('half');
  };

  const onHandleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const next = veitDockSnapForKey(snap, e.key);
    if (next == null) return;
    e.preventDefault();
    setSnap(next);
  };

  const backLabel = top?.back ?? t.back;
  const headRow = (
    <div className="flex min-h-11 min-w-0 items-center gap-1 px-2">
      {depth > 0 && onBack ? (
        <VeitButton
          variant="ghost"
          onClick={onBack}
          className="min-w-0 shrink-0 gap-1 px-2 text-muted-foreground hover:bg-muted hover:text-foreground hover:no-underline pointer-coarse:min-h-11"
          title={t.back}
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          <span className="max-w-40 truncate">{backLabel}</span>
        </VeitButton>
      ) : null}
      {shownMeta != null ? (
        <div className={`min-w-0 flex-1 ${depth > 0 && onBack ? '' : 'ps-2'}`}>
          <h2 id={titleId} ref={titleRef} tabIndex={-1} className="truncate text-base font-semibold text-foreground outline-none">
            {shownTitle}
          </h2>
          <div className="truncate text-xs text-muted-foreground">{shownMeta}</div>
        </div>
      ) : (
        <h2
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
          className={`min-w-0 flex-1 truncate text-base font-semibold text-foreground outline-none ${depth > 0 && onBack ? '' : 'ps-2'}`}
        >
          {shownTitle}
        </h2>
      )}
      {shownActions ? <div className="flex shrink-0 items-center gap-1">{shownActions}</div> : null}
      {collapsible && placement === 'side' ? (
        <VeitIconButton
          variant="ghost"
          size="sm"
          label={t.collapse}
          icon={
            side === 'start' ? (
              <PanelLeftClose className="size-4 rtl:-scale-x-100" aria-hidden />
            ) : (
              <PanelRightClose className="size-4 rtl:-scale-x-100" aria-hidden />
            )
          }
          onClick={() => setCollapsed(true)}
          className="text-muted-foreground no-underline hover:no-underline"
        />
      ) : null}
      {onClose ? (
        <VeitIconButton
          variant="ghost"
          size="sm"
          label={t.close}
          icon={<X className="size-4" aria-hidden />}
          onClick={onClose}
          className="text-muted-foreground no-underline hover:no-underline"
        />
      ) : null}
    </div>
  );

  if (!isSheet && collapsed) {
    const OpenIcon = side === 'start' ? PanelLeftOpen : PanelRightOpen;
    return (
      <section
        ref={rootRef}
        aria-labelledby={titleId}
        className={`${overlay ? 'absolute inset-y-overlay-inset z-20 rounded-2xl border border-glass-border bg-glass shadow-glass backdrop-blur-glass ' + (side === 'start' ? 'start-overlay-inset' : 'end-overlay-inset') : `relative h-full shrink-0 bg-card ${side === 'start' ? 'border-e' : 'border-s'} border-border`} flex w-dock-rail flex-col items-center gap-2 py-2 ${className}`.trim()}
      >
        <h2 id={titleId} className="sr-only">
          {ariaLabel}
        </h2>
        <VeitIconButton
          variant="ghost"
          label={t.expand}
          icon={<OpenIcon className="size-5 rtl:-scale-x-100" aria-hidden />}
          onClick={() => setCollapsed(false)}
          aria-expanded={false}
          className="text-foreground no-underline hover:no-underline"
        />
      </section>
    );
  }

  if (!isSheet) {
    const width = stage === 'wide' ? 'w-dock-wide' : 'w-dock-medium';
    const frame = overlay
      ? `absolute inset-y-overlay-inset z-20 max-w-full rounded-2xl border border-border bg-card shadow-glass ${side === 'start' ? 'start-overlay-inset' : 'end-overlay-inset'}`
      : `relative h-full max-w-full shrink-0 bg-card ${side === 'start' ? 'border-e' : 'border-s'} border-border`;
    return (
      <section ref={rootRef} aria-label={ariaLabel} className={`${frame} ${width} flex min-h-0 flex-col overflow-hidden ${className}`.trim()}>
        {/* Ohne Titel, Aktionen, Zurück, Einklappen und Schließen bleibt der Kopf weg (Inhalt bringt seinen Kopf mit). */}
        {sideHead ? (
          <div ref={headRef} className="shrink-0 border-b border-border py-1">
            {headRow}
          </div>
        ) : null}
        <VeitScrollArea>{content}</VeitScrollArea>
        {shownFooter ? <div className="shrink-0 border-t border-border">{shownFooter}</div> : null}
      </section>
    );
  }

  const peekVisible = shownPeek != null && snap === 'peek' && !dragging;
  const snapIndex = VEIT_DOCK_SNAPS.indexOf(snap);
  return (
    <section
      ref={rootRef}
      aria-label={ariaLabel}
      data-snap={snap}
      className={`absolute inset-x-0 bottom-0 z-30 flex max-h-full min-h-0 flex-col overflow-hidden rounded-t-2xl border border-b-0 border-border bg-card pb-safe-bottom shadow-glass ${heights == null ? 'h-dock-peek-min' : ''} ${className}`.trim()}
    >
      <div
        ref={headRef}
        // Der Griff liegt auf der Oberkante des Kopfs (keine eigene Zeile); ziehen lässt sich der ganze Kopf.
        className="relative shrink-0 cursor-grab touch-none select-none pt-3 active:cursor-grabbing"
        onPointerDown={onHeadPointerDown}
        onClickCapture={onHeadClickCapture}
        onClick={onHeadClick}
      >
        <button
          type="button"
          role="slider"
          aria-label={ariaLabel}
          aria-roledescription={t.handle}
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={VEIT_DOCK_SNAPS.length - 1}
          aria-valuenow={snapIndex}
          aria-valuetext={t[snap]}
          title={snap === 'full' ? t.collapse : t.expand}
          onClick={() => setSnap(veitDockSnapCycle(snap))}
          onKeyDown={onHandleKeyDown}
          className="absolute inset-x-0 top-0 z-10 mx-auto flex h-6 w-20 items-start justify-center rounded-full pt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="h-1.5 w-10 rounded-full bg-muted-foreground/50" aria-hidden />
        </button>
        {headRow}
      </div>
      {shownPeek != null ? (
        // Bleibt zum Messen der peek-Höhe eingehängt, ausgeblendet außerhalb des Flusses.
        <div
          ref={peekRef}
          aria-hidden={peekVisible ? undefined : true}
          className={peekVisible ? 'shrink-0 overflow-hidden px-4 pb-3' : 'pointer-events-none invisible absolute inset-x-0 top-0 px-4 pb-3'}
        >
          {shownPeek}
        </div>
      ) : null}
      {peekVisible ? null : snap === 'peek' && !dragging ? (
        <div className="min-h-0 flex-1 overflow-hidden">{content}</div>
      ) : (
        <VeitScrollArea>{content}</VeitScrollArea>
      )}
      {shownFooter && snap !== 'peek' ? <div className="shrink-0 border-t border-border">{shownFooter}</div> : null}
    </section>
  );
}
