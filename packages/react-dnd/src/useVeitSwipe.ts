import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

import {
  VEIT_SWIPE_AXIS_RATIO,
  VEIT_SWIPE_COMMIT_PX,
  VEIT_SWIPE_COMMIT_RATIO,
  VEIT_SWIPE_FLING_MIN_PX,
  VEIT_SWIPE_FLING_PX_PER_MS,
  VEIT_SWIPE_RESISTANCE,
  VEIT_SWIPE_SLOP_PX,
  VEIT_SWIPE_SPRING_MS,
} from './constants.js';
import { stepVeitSwipe, type VeitSwipeEvent, type VeitSwipeState, type VeitSwipeThresholds } from './veitSwipe.js';

const THRESHOLDS: VeitSwipeThresholds = {
  slopPx: VEIT_SWIPE_SLOP_PX,
  axisRatio: VEIT_SWIPE_AXIS_RATIO,
  commitPx: VEIT_SWIPE_COMMIT_PX,
  commitRatio: VEIT_SWIPE_COMMIT_RATIO,
  flingPxPerMs: VEIT_SWIPE_FLING_PX_PER_MS,
  flingMinPx: VEIT_SWIPE_FLING_MIN_PX,
  resistance: VEIT_SWIPE_RESISTANCE,
};

/**
 * Hier beginnt kein Wischen: Eingaben, Regler, editierbarer Text und alles mit `data-veit-swipe-ignore`
 * (z. B. eine waagrecht scrollende Tabelle, die selbst `pan-x` braucht).
 */
const IGNORE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="slider"], [data-veit-swipe-ignore]';

export type UseVeitSwipeOptions = {
  /** Der Inhalt, der dem Finger folgt (bekommt `bind`; sein Elternelement sollte `overflow-hidden` haben). */
  ref: RefObject<HTMLElement | null>;
  /** Wisch nach rechts: zum vorherigen Nachbarn. */
  onPrev?: () => void;
  /** Wisch nach links: zum nächsten Nachbarn. */
  onNext?: () => void;
  /** Gibt es einen Vorgänger? Sonst nur Gummiband. Standard: `onPrev` vorhanden. */
  canPrev?: boolean;
  /** Gibt es einen Nachfolger? Sonst nur Gummiband. Standard: `onNext` vorhanden. */
  canNext?: boolean;
};

export type VeitSwipeBind = {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  /** Schluckt den Klick nach einem Wisch (kein versehentliches Öffnen). */
  onClickCapture: (event: ReactMouseEvent<HTMLElement>) => void;
  /** `touch-pan-y`: senkrecht scrollt der Browser, waagrecht wischt der Hook. */
  className: string;
};

export type UseVeitSwipeResult = {
  bind: VeitSwipeBind;
  /** Aktuelle Verschiebung (px, positiv = nach rechts), z. B. für einen Randhinweis. Der Hook verschiebt `ref` selbst. */
  offset: number;
};

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Waagrecht wischen = vor/zurück zum Nachbarn; ein Muster für alle Dienste. Nur Touch und Stift (die Maus wählt über
 * Knöpfe). Senkrechtes Scrollen hat Vorrang, Schwellen, Gummiband und Rückfederung sind fest (Grundregel 6).
 * Die Logik steckt in `stepVeitSwipe`; der Hook bindet nur Pointer-Events daran und verschiebt `ref`.
 */
export function useVeitSwipe(options: UseVeitSwipeOptions): UseVeitSwipeResult {
  const { ref } = options;
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const stateRef = useRef<VeitSwipeState>({ kind: 'idle' });
  const swallowClick = useRef(false);
  const frame = useRef<number | null>(null);
  const springTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [offset, setOffset] = useState(0);
  const offsetRef = useRef(0);

  const paint = (value: number, animate: boolean) => {
    const element = ref.current;
    offsetRef.current = value;
    if (element) {
      if (springTimer.current !== null) clearTimeout(springTimer.current);
      springTimer.current = null;
      const spring = animate && !reducedMotion();
      element.style.transition = spring ? `transform ${VEIT_SWIPE_SPRING_MS}ms ease-out` : 'none';
      element.style.transform = value === 0 ? '' : `translate3d(${value}px, 0, 0)`;
      if (spring) {
        springTimer.current = setTimeout(() => {
          springTimer.current = null;
          if (offsetRef.current === 0 && ref.current) ref.current.style.transition = '';
        }, VEIT_SWIPE_SPRING_MS);
      } else if (value === 0) {
        element.style.transition = '';
      }
    }
    // Zustand höchstens einmal je Bild melden.
    if (frame.current === null && typeof requestAnimationFrame === 'function') {
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        setOffset(offsetRef.current);
      });
    } else if (typeof requestAnimationFrame !== 'function') {
      setOffset(value);
    }
  };

  const dispatch = (event: VeitSwipeEvent, pointerId?: number) => {
    const o = latest.current;
    const canPrev = o.canPrev ?? Boolean(o.onPrev);
    const canNext = o.canNext ?? Boolean(o.onNext);
    const width = ref.current?.getBoundingClientRect().width ?? 0;
    const step = stepVeitSwipe(stateRef.current, event, { canPrev, canNext, width, thresholds: THRESHOLDS });
    const wasTracking = stateRef.current.kind === 'tracking';
    stateRef.current = step.state;
    if (step.captured && pointerId !== undefined) {
      try {
        ref.current?.setPointerCapture(pointerId);
      } catch {
        // Zeiger schon weg.
      }
    }
    if (step.result === undefined) {
      if (step.state.kind === 'tracking') paint(step.offset, false);
      return;
    }
    if (wasTracking) swallowClick.current = true;
    if (step.result === 'prev' || step.result === 'next') {
      paint(0, false);
      if (step.result === 'prev') o.onPrev?.();
      else o.onNext?.();
    } else {
      paint(0, true);
    }
  };

  const accepts = (event: ReactPointerEvent<HTMLElement>): boolean =>
    event.pointerType === 'touch' || event.pointerType === 'pen';

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (!accepts(event)) return;
    swallowClick.current = false;
    const target = event.target as Element | null;
    if (stateRef.current.kind === 'idle' && target?.closest?.(IGNORE_SELECTOR)) return;
    dispatch({ type: 'down', id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!accepts(event) || stateRef.current.kind === 'idle') return;
    dispatch(
      { type: 'move', id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp },
      event.pointerId,
    );
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    if (!accepts(event) || stateRef.current.kind === 'idle') return;
    dispatch({ type: 'up', id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp });
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLElement>) => {
    if (stateRef.current.kind === 'idle') return;
    dispatch({ type: 'cancel', id: event.pointerId });
  };

  const onClickCapture = (event: ReactMouseEvent<HTMLElement>) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  // Zusätzlich direkt am Element: wirkt auch, wenn der Host `@veit/react-dnd` nicht in Tailwinds `@source` hat.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.touchAction = 'pan-y';
    return () => {
      element.style.touchAction = '';
    };
  }, [ref]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      if (springTimer.current !== null) clearTimeout(springTimer.current);
    },
    [],
  );

  return {
    bind: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClickCapture, className: 'touch-pan-y' },
    offset,
  };
}
