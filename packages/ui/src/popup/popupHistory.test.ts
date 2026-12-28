import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  openPopupEntry,
  popupHistoryKey,
  popupHistorySettled,
  removePopupEntry,
  resetPopupHistoryForTests,
  type PopupHistoryEntry,
} from './popupHistory.js';

type State = Record<string, unknown> | null;

/** Verlauf wie im Browser: `go` springt später und meldet sich mit `popstate`. */
function fakeHistory() {
  const entries: State[] = [{ id: 0 }];
  const urls = ['/seite'];
  let at = 0;
  const listeners: ((event: unknown) => void)[] = [];
  const router: number[] = [];
  /** So springt die Person selbst; `history.go` ruft nur der Router. */
  function jump(delta: number) {
    setTimeout(() => {
      const to = at + delta;
      if (to < 0 || to >= entries.length || delta === 0) return;
      at = to;
      let stopped = false;
      for (const listener of listeners) listener({ stopImmediatePropagation: () => (stopped = true) });
      if (!stopped) router.push(at);
    }, 1);
  }
  const history = {
    get state() {
      return entries[at] ?? null;
    },
    pushState(next: State) {
      entries.splice(at + 1, entries.length, next);
      urls.splice(at + 1, urls.length, urls[at]!);
      at += 1;
    },
    replaceState(next: State, _: string, url?: string) {
      entries[at] = next;
      if (url != null) urls[at] = url;
    },
    go: jump,
  };
  (globalThis as { window?: unknown }).window = {
    history,
    location: {
      get href() {
        return urls[at];
      },
    },
    addEventListener: (_: string, listener: (event: unknown) => void) => listeners.push(listener),
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 15));
  return {
    entries,
    router,
    url: () => urls[at],
    replace: (url: string) => history.replaceState({ id: history.state?.id }, '', url),
    at: () => at,
    settle,
    back: async (steps = 1) => {
      jump(-steps);
      await settle();
    },
    forward: async () => {
      jump(1);
      await settle();
    },
    navigate: (id = 9) => history.pushState({ id }),
    go: (delta: number) => history.go(delta),
    navigateWith: (extra: Record<string, unknown>) => history.pushState({ ...(history.state ?? {}), ...extra }),
  };
}

let closed: string[];
function entry(id: string, extra: Partial<PopupHistoryEntry> = {}): PopupHistoryEntry {
  return { key: popupHistoryKey(id), onBack: () => void closed.push(id), ...extra };
}

describe('popupHistory', () => {
  beforeEach(() => {
    resetPopupHistoryForTests();
    closed = [];
  });

  it('Zurück schließt nur das oberste Popup', async () => {
    const h = fakeHistory();
    openPopupEntry(entry('a'));
    openPopupEntry(entry('b'));
    await h.back();
    assert.deepEqual(closed, ['b']);
    await h.back();
    assert.deepEqual(closed, ['b', 'a']);
    assert.equal(h.at(), 0);
  });

  it('Einträge von vor dem Neuladen der Seite sind weg, bevor ein neues Popup seinen bekommt', async () => {
    const h = fakeHistory();
    h.navigateWith({ veit_popup_alt__r_1_: true });
    h.navigateWith({ veit_popup_alt__r_2_: true });
    openPopupEntry(entry('a'));
    await h.settle();
    await h.back();
    await h.settle();
    assert.deepEqual(closed, ['a']);
    assert.equal(h.at(), 0);
  });

  it('ein Sprung über mehrere Einträge schließt alle dazwischen', async () => {
    const h = fakeHistory();
    openPopupEntry(entry('a'));
    openPopupEntry(entry('b'));
    await h.back(2);
    assert.deepEqual(closed, ['b', 'a']);
  });

  it('schließt die App selbst, baut der Verlauf still mit ab', async () => {
    const h = fakeHistory();
    const a = entry('a');
    const b = entry('b');
    openPopupEntry(a);
    openPopupEntry(b);
    removePopupEntry(b);
    removePopupEntry(a);
    await h.settle();
    assert.deepEqual(closed, []);
    assert.equal(h.at(), 0);
  });

  it('eins schließen und im selben Zug eins öffnen übernimmt den Eintrag', async () => {
    const h = fakeHistory();
    const a = entry('a');
    const b = entry('b');
    openPopupEntry(a);
    removePopupEntry(a);
    openPopupEntry(b);
    await h.settle();
    assert.equal(h.at(), 1);
    assert.deepEqual(closed, []);
    await h.back();
    assert.deepEqual(closed, ['b']);
    assert.equal(h.at(), 0);
  });

  it('öffnen, während der Verlauf noch springt, wartet auf die Ankunft', async () => {
    const h = fakeHistory();
    const a = entry('a');
    openPopupEntry(a);
    removePopupEntry(a);
    await Promise.resolve();
    const b = entry('b');
    openPopupEntry(b);
    await h.settle();
    assert.deepEqual(closed, []);
    await h.back();
    assert.deepEqual(closed, ['b']);
    assert.equal(h.at(), 0);
  });

  it('ungespeicherte Änderungen halten Zurück auf, ohne dass der Router es merkt', async () => {
    const h = fakeHistory();
    let asked = 0;
    const a = entry('a', { onBack: () => (asked += 1) === 0 });
    openPopupEntry(a);
    await h.back();
    assert.equal(asked, 1);
    assert.deepEqual(closed, []);
    assert.equal(h.at(), 1);
    assert.deepEqual(h.router, []);
    removePopupEntry(a);
    await h.settle();
    assert.equal(h.at(), 0);
  });

  it('eine Nachfrage, die beim Aufhalten öffnet, bekommt ihren eigenen Eintrag', async () => {
    const h = fakeHistory();
    const prompt = entry('frage');
    const a = entry('a', {
      onBack: () => {
        openPopupEntry(prompt);
        return false;
      },
    });
    openPopupEntry(a);
    await h.back();
    assert.equal(h.at(), 2);
    removePopupEntry(prompt);
    removePopupEntry(a);
    await h.settle();
    assert.equal(h.at(), 0);
  });

  it('nach dem Weiternavigieren dreht Schließen die Navigation nicht zurück', async () => {
    const h = fakeHistory();
    const a = entry('a');
    openPopupEntry(a);
    h.navigate();
    removePopupEntry(a);
    await h.settle();
    assert.equal(h.at(), 2);
  });

  it('überspringt übrig gebliebene Einträge geschlossener Popups', async () => {
    const h = fakeHistory();
    const a = entry('a');
    openPopupEntry(a);
    h.navigate();
    removePopupEntry(a);
    await h.settle();
    assert.equal(h.at(), 2);
    await h.back();
    assert.equal(h.at(), 0);
  });

  it('öffnet sich im selben Zug eins darüber, bleibt es beim Schließen des unteren offen', async () => {
    const h = fakeHistory();
    const parent = entry('unten');
    const a = entry('a');
    const b = entry('b');
    openPopupEntry(parent);
    openPopupEntry(a);
    openPopupEntry(b);
    removePopupEntry(a);
    await h.settle();
    assert.deepEqual(closed, []);
    await h.back();
    assert.deepEqual(closed, ['b']);
    assert.equal(h.at(), 1);
    await h.back();
    assert.deepEqual(closed, ['b', 'unten']);
    assert.equal(h.at(), 0);
  });

  it('ersetzt die App die Adresse (Filter), hält das Popup und die Adresse gilt danach auf der Seite', async () => {
    const h = fakeHistory();
    const sheet = entry('filter');
    openPopupEntry(sheet);
    h.replace('/seite?q=1');
    openPopupEntry(entry('wahl'));
    h.replace('/seite?q=2');
    await h.back();
    assert.deepEqual(closed, ['wahl']);
    assert.equal(h.url(), '/seite?q=2');
    removePopupEntry(sheet);
    await h.settle();
    assert.equal(h.at(), 0);
    assert.equal(h.url(), '/seite?q=2');
  });

  it('eine Seite darüber lässt Panels der unteren offen, der Router springt über alle Einträge dazwischen', async () => {
    const h = fakeHistory();
    openPopupEntry(entry('panel'));
    h.navigate();
    openPopupEntry(entry('a'));
    openPopupEntry(entry('b'));
    assert.equal(h.at(), 4);
    h.go(-1);
    await h.settle();
    assert.equal(h.at(), 1);
    assert.deepEqual(closed, []);
    await h.back();
    assert.deepEqual(closed, ['panel']);
    await popupHistorySettled();
  });

  it('schließt beim Zurück der Router-Seite ihr Panel mit, bleibt das der unteren offen', async () => {
    const h = fakeHistory();
    openPopupEntry(entry('unten'));
    h.navigate();
    const oben = entry('oben');
    openPopupEntry(oben);
    removePopupEntry(oben);
    await Promise.resolve();
    h.go(-1);
    await h.settle();
    assert.equal(h.at(), 1);
    assert.deepEqual(closed, []);
    assert.deepEqual(h.router, [1]);
  });

  it('der Router springt über mehrere Seiten samt ihren Panels', async () => {
    const h = fakeHistory();
    h.navigate(1);
    openPopupEntry(entry('panel'));
    h.navigate(2);
    openPopupEntry(entry('b'));
    h.go(-2);
    await h.settle();
    assert.equal(h.at(), 0);
  });
});
