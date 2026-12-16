import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import { veitCodeBlockTextsFor, veitScrollEdges } from './veitCodeBlockLogic.ts';
import {
  observeVeitSentinel,
  shouldVeitLoadMore,
  VEIT_INFINITE_ROOT_MARGIN,
  veitIntersectionObserverCtor,
  veitLoadMoreTextsFor,
  veitScrollParent,
} from './veitInfiniteScroll.ts';
import {
  veitRatingFill,
  veitRatingKeyStep,
  veitRatingStarLabel,
  veitRatingSummary,
  veitRatingTexts,
  veitRatingToggle,
} from './veitRatingLogic.ts';

/** IntersectionObserver-Attrappe: merkt sich Instanzen, `intersect` meldet Sichtbarkeit wie der Browser. */
class FakeObserver {
  static instances: FakeObserver[] = [];
  readonly targets: unknown[] = [];
  disconnected = false;
  readonly callback: IntersectionObserverCallback;
  readonly options: IntersectionObserverInit;
  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback;
    this.options = options;
    FakeObserver.instances.push(this);
  }
  observe(target: unknown) {
    this.targets.push(target);
  }
  disconnect() {
    this.disconnected = true;
  }
  intersect(isIntersecting: boolean) {
    const entries = this.targets.map((target) => ({ target, isIntersecting }) as unknown as IntersectionObserverEntry);
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

test('Nachladen nur sichtbar, mit weiteren Seiten, ohne laufendes Laden und ohne Fehler', () => {
  assert.equal(shouldVeitLoadMore({ visible: true, hasMore: true, busy: false, failed: false }), true);
  assert.equal(shouldVeitLoadMore({ visible: false, hasMore: true, busy: false, failed: false }), false);
  assert.equal(shouldVeitLoadMore({ visible: true, hasMore: false, busy: false, failed: false }), false);
  assert.equal(shouldVeitLoadMore({ visible: true, hasMore: true, busy: true, failed: false }), false);
  assert.equal(shouldVeitLoadMore({ visible: true, hasMore: true, busy: false, failed: true }), false);
});

test('ohne IntersectionObserver: kein Beobachten (dann Knopf „Mehr laden“)', () => {
  assert.equal(veitIntersectionObserverCtor({}), null);
  assert.equal(observeVeitSentinel({} as Element, () => {}, { Observer: null }), null);
});

test('Sentinel wird mit großzügigem Vorlauf beobachtet und beim Aufräumen getrennt', () => {
  FakeObserver.instances = [];
  const seen: boolean[] = [];
  const stop = observeVeitSentinel({} as Element, (visible) => seen.push(visible), {
    Observer: FakeObserver as unknown as typeof IntersectionObserver,
  });
  const observer = FakeObserver.instances[0]!;
  assert.equal(observer.options.rootMargin, VEIT_INFINITE_ROOT_MARGIN);
  observer.intersect(true);
  observer.intersect(false);
  assert.deepEqual(seen, [true, false]);
  stop?.();
  assert.equal(observer.disconnected, true);
});

test('Scroll-Container ist der nächste Vorfahre mit overflow auto/scroll', () => {
  const main = { parentElement: null, overflowY: 'auto' };
  const wrap = { parentElement: main, overflowY: 'visible' };
  const sentinel = { parentElement: wrap };
  const styleOf = (node: Element) => ({ overflowY: (node as unknown as { overflowY: string }).overflowY });
  assert.equal(veitScrollParent(sentinel as unknown as Element, styleOf), main);
  assert.equal(veitScrollParent({ parentElement: wrap } as unknown as Element, () => ({ overflowY: 'visible' })), null);
});

test('Texte de/en mit Rückfall auf Englisch', () => {
  assert.equal(veitLoadMoreTextsFor('de-DE').loadMore, 'Mehr laden');
  assert.equal(veitLoadMoreTextsFor('fr').loadMore, 'Load more');
  assert.equal(veitCodeBlockTextsFor('de').copy, 'Kopieren');
});

test('Sterne: Teilfüllung auf Viertel gerundet', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => veitRatingFill(3.6, n)), [1, 1, 1, 0.5, 0]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => veitRatingFill(4.8, n)), [1, 1, 1, 1, 0.75]);
  assert.equal(veitRatingFill(0.1, 1), 0);
  assert.equal(veitRatingFill(5, 5), 1);
});

test('Sterne-Eingabe: derselbe Stern noch einmal nimmt zurück', () => {
  assert.equal(veitRatingToggle(null, 3), 3);
  assert.equal(veitRatingToggle(3, 3), null);
  assert.equal(veitRatingToggle(3, 4), 4);
});

test('Sterne-Eingabe: Tastatur', () => {
  assert.equal(veitRatingKeyStep(null, 'ArrowRight'), 1);
  assert.equal(veitRatingKeyStep(5, 'ArrowRight'), 5);
  assert.equal(veitRatingKeyStep(1, 'ArrowLeft'), 1);
  assert.equal(veitRatingKeyStep(3, 'ArrowDown'), 2);
  assert.equal(veitRatingKeyStep(3, 'End'), 5);
  assert.equal(veitRatingKeyStep(3, 'Home'), 1);
  assert.equal(veitRatingKeyStep(3, 'Delete'), null);
  assert.equal(veitRatingKeyStep(3, '4'), 4);
  assert.equal(veitRatingKeyStep(3, 'Tab'), undefined);
});

test('Sterne: Namen mit Einzahl und Mehrzahl', () => {
  const de = veitRatingTexts.de;
  assert.equal(veitRatingSummary(de, '4,5', 12), '4,5 von 5 Sternen, 12 Bewertungen');
  assert.equal(veitRatingSummary(de, '4', 1), '4 von 5 Sternen, 1 Bewertung');
  assert.equal(veitRatingSummary(de, '4', undefined), '4 von 5 Sternen');
  assert.equal(veitRatingStarLabel(de, 1), '1 Stern');
  assert.equal(veitRatingStarLabel(veitRatingTexts.en, 3), '3 stars');
});

test('Codeblock: Randschatten nur, wo Code verborgen ist', () => {
  assert.deepEqual(veitScrollEdges({ scrollLeft: 0, scrollWidth: 300, clientWidth: 300 }), { start: false, end: false });
  assert.deepEqual(veitScrollEdges({ scrollLeft: 0, scrollWidth: 600, clientWidth: 300 }), { start: false, end: true });
  assert.deepEqual(veitScrollEdges({ scrollLeft: 150, scrollWidth: 600, clientWidth: 300 }), { start: true, end: true });
  assert.deepEqual(veitScrollEdges({ scrollLeft: 300, scrollWidth: 600, clientWidth: 300 }), { start: true, end: false });
  assert.deepEqual(veitScrollEdges({ scrollLeft: -300, scrollWidth: 600, clientWidth: 300 }), { start: true, end: false }, 'rtl');
});
