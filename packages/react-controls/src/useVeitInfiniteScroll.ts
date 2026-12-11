import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import {
  observeVeitSentinel,
  shouldVeitLoadMore,
  veitIntersectionObserverCtor,
  veitScrollParent,
} from './veitInfiniteScroll.js';

export type UseVeitInfiniteScrollOptions = {
  hasMore: boolean;
  busy: boolean;
  /** Letztes Nachladen ist fehlgeschlagen: nicht weiter versuchen, bis der Fehler weg ist. */
  failed: boolean;
  onMore: () => void;
  /** Gemerkte Scroll-Position, die nach dem Zurücknavigieren wiederhergestellt wird (einmal). */
  restoreScrollTop?: number | null;
  /** Meldet die Scroll-Position des Scroll-Containers, um sie für das Zurücknavigieren zu merken. */
  onScrollTop?: (top: number) => void;
};

export type UseVeitInfiniteScrollResult = {
  /** Callback-Ref für den Sentinel am Listenende. */
  sentinelRef: (element: HTMLElement | null) => void;
  /** `false` ohne IntersectionObserver: dann einen Knopf „Mehr laden“ zeigen. */
  supported: boolean;
};

/**
 * Lädt nach, sobald der Sentinel in den Vorlauf (600 px) vor dem Listenende scrollt; im nächsten scrollenden
 * Vorfahren, nicht nur im Fenster. Ist der Sentinel nach einer Seite noch im Vorlauf, folgt die nächste.
 */
export function useVeitInfiniteScroll({
  hasMore,
  busy,
  failed,
  onMore,
  restoreScrollTop = null,
  onScrollTop,
}: UseVeitInfiniteScrollOptions): UseVeitInfiniteScrollResult {
  const [sentinel, sentinelRef] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [supported] = useState(() => veitIntersectionObserverCtor() !== null);
  const onMoreRef = useRef(onMore);
  const onScrollTopRef = useRef(onScrollTop);
  useEffect(() => {
    onMoreRef.current = onMore;
    onScrollTopRef.current = onScrollTop;
  });

  useEffect(() => {
    if (!sentinel) return;
    const stop = observeVeitSentinel(sentinel, setVisible, { root: veitScrollParent(sentinel) });
    return () => stop?.();
  }, [sentinel]);

  useEffect(() => {
    if (shouldVeitLoadMore({ visible, hasMore, busy, failed })) onMoreRef.current();
  }, [visible, hasMore, busy, failed]);

  const restore = useRef(restoreScrollTop);
  useLayoutEffect(() => {
    if (!sentinel) return;
    const container = veitScrollParent(sentinel) ?? document.scrollingElement;
    if (!container) return;
    if (restore.current !== null) {
      container.scrollTop = restore.current;
      restore.current = null;
    }
    const target: Element | Window = container === document.scrollingElement ? window : container;
    const remember = () => onScrollTopRef.current?.(container.scrollTop);
    target.addEventListener('scroll', remember, { passive: true });
    return () => target.removeEventListener('scroll', remember);
  }, [sentinel]);

  return { sentinelRef, supported };
}
