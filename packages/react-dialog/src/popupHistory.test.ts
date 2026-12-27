import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  dismissPopupEntry,
  isTopPopupEntry,
  openPopupEntry,
  popupHistoryKey,
  veitPopupHistorySettled,
  removePopupEntry,
  resetPopupHistoryForTests,
  type PopupHistoryEntry,
} from './popupHistory.js';

type State = Record<string, unknown> | null;

/** Verlauf wie im Browser: `go` springt später und meldet sich mit `popstate`. */
function fakeHistory() {
  const entries: State[] = [{ idx: 0 }];
  const urls = ['/seite'];
  let at = 0;
  const listeners: ((event: unknown) => void)[] = [];
  const router: number[] = [];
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
    go(delta: number) {
      setTimeout(() => {
        const to = at + delta;
        if (to < 0 || to >= entries.length || delta === 0) return;
        at = to;
        let stopped = false;
        for (const listener of listeners) listener({ stopImmediatePropagation: () => (stopped = true) });
        if (!stopped) router.push(at);
      }, 1);
    },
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
    replace: (url: string) => history.replaceState({ idx: history.state?.idx }, '', url),
    at: () => at,
    settle,
    back: async (steps = 1) => {
      history.go(-steps);
      await settle();
    },
    forward: async () => {
      history.go(1);
      await settle();
    },
    navigate: () => history.pushState({ idx: 9 }),
    navigateWith: (extra: Record<string, unknown>) => history.pushState({ ...(history.state ?? {}), ...extra }),
  };
}

let closed: string[];
function entry(id: string, extra: Partial<PopupHistoryEntry> = {}): PopupHistoryEntry {
  return { key: popupHistoryKey(id), url: false, close: () => closed.push(id), ...extra };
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

  it('dismiss schließt samt allem darüber und lässt keinen Eintrag zurück', async () => {
    const h = fakeHistory();
    const a = entry('a');
    openPopupEntry(a);
    openPopupEntry(entry('b'));
    dismissPopupEntry(a);
    await h.settle();
    assert.deepEqual(closed, ['b', 'a']);
    assert.equal(h.at(), 0);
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
    assert.equal(isTopPopupEntry(b), true);
    await h.back();
    assert.deepEqual(closed, ['b']);
    assert.equal(h.at(), 0);
  });

  it('ungespeicherte Änderungen halten Zurück auf, ohne dass der Router es merkt', async () => {
    const h = fakeHistory();
    let asked = 0;
    const a = entry('a', { guard: () => (asked += 1) > 0 });
    openPopupEntry(a);
    await h.back();
    assert.equal(asked, 1);
    assert.deepEqual(closed, []);
    assert.equal(h.at(), 1);
    assert.deepEqual(h.router, []);
    dismissPopupEntry(a);
    await h.settle();
    assert.deepEqual(closed, ['a']);
    assert.equal(h.at(), 0);
  });

  it('eine Nachfrage, die beim Aufhalten öffnet, bekommt ihren eigenen Eintrag', async () => {
    const h = fakeHistory();
    const prompt = entry('frage');
    const a = entry('a', {
      guard: () => {
        openPopupEntry(prompt);
        return true;
      },
    });
    openPopupEntry(a);
    await h.back();
    assert.equal(isTopPopupEntry(prompt), true);
    assert.equal(h.at(), 2);
    dismissPopupEntry(a);
    await h.settle();
    assert.deepEqual(closed, ['frage', 'a']);
    assert.equal(h.at(), 0);
  });

  it('nach dem Weiternavigieren dreht Schließen die Navigation nicht zurück', async () => {
    const h = fakeHistory();
    const a = entry('a');
    openPopupEntry(a);
    h.navigate();
    dismissPopupEntry(a);
    await h.settle();
    assert.deepEqual(closed, ['a']);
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

  it('ein Sprung auf eine andere Seite übernimmt die ersetzte Adresse nicht', async () => {
    const h = fakeHistory();
    h.navigate();
    openPopupEntry(entry('filter'));
    h.replace('/seite?q=1');
    await h.back(2);
    assert.deepEqual(closed, ['filter']);
    assert.equal(h.url(), '/seite');
  });

  it('Popup mit Adresse: Zurück zu einem anderen Datensatz lässt es offen, Zurück zur Liste schließt es', async () => {
    const h = fakeHistory();
    h.navigateWith({ id: 1 });
    const card = entry('karte', { url: true });
    openPopupEntry(card);
    assert.equal(h.at(), 1);
    h.navigateWith({ id: 2 });
    await h.back();
    assert.deepEqual(closed, []);
    await h.back();
    assert.deepEqual(closed, ['karte']);
    assert.equal(h.at(), 0);
  });

  it('Popup mit Adresse liegt unter dem, was darüber offen ist', async () => {
    const h = fakeHistory();
    h.navigateWith({ id: 1 });
    const card = entry('karte', { url: true });
    openPopupEntry(card);
    openPopupEntry(entry('wahl'));
    dismissPopupEntry(card);
    await h.settle();
    assert.deepEqual(closed, ['wahl', 'karte']);
    assert.equal(h.at(), 0);
    await veitPopupHistorySettled();
  });
});
