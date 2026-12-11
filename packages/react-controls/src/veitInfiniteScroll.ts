/**
 * Endlos-Scroll ohne React: Sentinel am Listenende beobachten und melden, wann nachgeladen werden soll.
 * Getrennt vom Hook, damit die Logik ohne DOM-Umgebung testbar ist (`veitInfiniteScroll.test.ts`).
 * Herkunft: Lampdesigner (`features/infinite`).
 */

/** Großzügiger Vorlauf, damit die nächste Seite lädt, bevor das Listenende sichtbar wird (fest, Grundregel 6). */
export const VEIT_INFINITE_ROOT_MARGIN = '600px 0px';

export type VeitInfiniteState = { visible: boolean; hasMore: boolean; busy: boolean; failed: boolean };

/** Nachladen nur, wenn der Sentinel im Vorlauf liegt, es noch Seiten gibt, nichts läuft und kein Fehler ansteht. */
export function shouldVeitLoadMore({ visible, hasMore, busy, failed }: VeitInfiniteState): boolean {
  return visible && hasMore && !busy && !failed;
}

type ObserverCtor = typeof IntersectionObserver;

/** IntersectionObserver der Umgebung, sonst `null` (dann zeigt `VeitLoadMore` den Knopf „Mehr laden“). */
export function veitIntersectionObserverCtor(
  scope: { IntersectionObserver?: ObserverCtor } = globalThis,
): ObserverCtor | null {
  return typeof scope.IntersectionObserver === 'function' ? scope.IntersectionObserver : null;
}

type StyleOf = (element: Element) => { overflowY: string };

/**
 * Nächster scrollbarer Vorfahre. Apps scrollen oft in `<main>` statt im Fenster; mit dem Viewport als Root würde der
 * Vorlauf (rootMargin) am Rand von `<main>` abgeschnitten. `null` heißt Viewport.
 */
export function veitScrollParent(
  element: Element | null,
  styleOf: StyleOf = (node) => getComputedStyle(node),
): Element | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    const { overflowY } = styleOf(node);
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') return node;
  }
  return null;
}

/** Beobachtet `sentinel` und meldet jede Sichtbarkeitsänderung; gibt das Aufräumen zurück (oder `null` ohne Observer). */
export function observeVeitSentinel(
  sentinel: Element,
  onChange: (visible: boolean) => void,
  {
    root = null,
    rootMargin = VEIT_INFINITE_ROOT_MARGIN,
    Observer = veitIntersectionObserverCtor(),
  }: { root?: Element | null; rootMargin?: string; Observer?: ObserverCtor | null } = {},
): (() => void) | null {
  if (!Observer) return null;
  const observer = new Observer(
    (entries) => {
      const entry = entries[entries.length - 1];
      if (entry) onChange(entry.isIntersecting);
    },
    { root, rootMargin },
  );
  observer.observe(sentinel);
  return () => observer.disconnect();
}

/** Texte von `VeitLoadMore`. */
export type VeitLoadMoreTexts = {
  /** Screenreader-Text der Ladeanzeige. */
  loading: string;
  retry: string;
  loadMore: string;
};

export const veitLoadMoreTexts: Record<'de' | 'en', VeitLoadMoreTexts> = {
  de: { loading: 'Weitere Einträge werden geladen', retry: 'Erneut versuchen', loadMore: 'Mehr laden' },
  en: { loading: 'Loading more', retry: 'Try again', loadMore: 'Load more' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitLoadMoreTextsFor(locale: string | undefined): VeitLoadMoreTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitLoadMoreTexts.de : veitLoadMoreTexts.en;
}
