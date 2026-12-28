/**
 * Popups und Browser-Verlauf, eine Regel für alles: Jedes offene Popup (auch Menü, Vollbild, Ebene eines Panels) hat
 * einen Schlüssel in `history.state`. Bei jedem `popstate` schließt genau das, dessen Schlüssel im erreichten Eintrag
 * fehlt. Zurück am Telefon, im Browser und langes Drücken auf Zurück laufen damit gleich.
 *
 * Seiten bleiben gemountet, wenn eine andere darüber liegt (React Navigation, `id` in `history.state`). Popups und
 * Panels gehören deshalb zu ihrer Seite: Ein `popstate` auf eine andere lässt sie in Ruhe.
 *
 * Wie viele Einträge abzubauen sind, steht immer im aktuellen Eintrag selbst (Schlüssel geschlossener Popups am Ende).
 */
export type PopupHistoryEntry = {
  key: string;
  /** Schließt; `false`: bleibt trotz Zurück offen (ungespeicherte Änderungen, etwas läuft). */
  onBack: () => boolean | void;
};

const KEY_PREFIX = 'veit_popup_';
/** Je Laden der Seite anders: `useId` zählt nach dem Neuladen von vorn, der Verlauf behält die alten Schlüssel. */
const LOAD_ID = Date.now().toString(36);
const stack: PopupHistoryEntry[] = [];
/** Warten auf ihren Eintrag, weil der Verlauf gerade springt. */
const waiting = new Set<PopupHistoryEntry>();
/** Seite, auf der ein Popup aufging. */
const pageOf = new WeakMap<PopupHistoryEntry, unknown>();
/** Seiten in der Reihenfolge des Verlaufs, mit der Zahl ihrer Popup-Einträge beim Verlassen. */
let trail: { id: unknown; depth: number }[] = [];
let trimQueued = false;
let travelling: ReturnType<typeof setTimeout> | null = null;
/** Weite des laufenden Sprungs; `history.state` zeigt bis zur Ankunft noch den alten Eintrag. */
let onTheWay = 0;
/** Seite vor dem nächsten `popstate`. */
let currentPage: unknown;
/** Der nächste Sprung stellt nur einen abgelehnten wieder her. */
let restoring = false;
/** `onBack` läuft gerade: was dabei aufgeht, bekommt seinen Eintrag erst danach. */
let asking = false;
let attached = false;
/** Die eigentlichen Methoden von `history`, siehe `attach`. */
let pushState: (state: unknown) => void = () => undefined;
let replaceState: (state: unknown, url?: string) => void = () => undefined;
let go: (delta: number) => void = () => undefined;
/** Die App hat bei offenem Popup die Adresse ersetzt (Filter, Reiter): gilt nach dem Schließen auch darunter. */
let carried: { state: Record<string, unknown>; href: string } | null = null;

export function popupHistoryKey(id: string): string {
  return `${KEY_PREFIX}${LOAD_ID}_${id}`;
}

function toState(raw: unknown): Record<string, unknown> {
  return raw != null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}
const state = () => toState(window.history.state);
const hasKey = (key: string) => key in state();
const popupKeys = (from: Record<string, unknown>) => Object.keys(from).filter((key) => key.startsWith(KEY_PREFIX));

/** Schlüssel, die zu keinem offenen Popup mehr gehören und ganz oben liegen. */
function staleTail(): string[] {
  const keys = popupKeys(state());
  let from = keys.length;
  while (from > 0 && !stack.some((entry) => entry.key === keys[from - 1])) from -= 1;
  return keys.slice(from);
}

function travel(delta: number): void {
  if (travelling != null) clearTimeout(travelling);
  // Ohne Ziel (Anfang des Verlaufs) kommt kein `popstate`.
  travelling = setTimeout(arrived, 600);
  onTheWay = delta;
  go(delta);
}

function arrived(): void {
  if (travelling != null) clearTimeout(travelling);
  travelling = null;
  onTheWay = 0;
  restoring = false;
  const late = stack.filter((entry) => waiting.has(entry));
  waiting.clear();
  for (const entry of late) write(entry);
  queueTrim();
}

/** Einträge geschlossener Popups abbauen, sonst täte Zurück scheinbar nichts. Erst am Ende des Zuges, siehe `write`. */
function queueTrim(): void {
  if (trimQueued) return;
  trimQueued = true;
  queueMicrotask(() => {
    trimQueued = false;
    if (travelling != null) return;
    const count = staleTail().length;
    if (count > 0) travel(-count);
  });
}

function write(entry: PopupHistoryEntry): void {
  if (travelling != null || asking) {
    waiting.add(entry);
    return;
  }
  // Im selben Zug wurde ein anderes geschlossen: dessen Eintrag übernehmen statt zurück und wieder vor.
  const reuse = staleTail().pop();
  const next = { ...state() };
  pageOf.set(entry, next.id);
  currentPage = next.id;
  if (reuse != null) delete next[reuse];
  next[entry.key] = true;
  if (reuse != null) replaceState(next);
  else pushState(next);
}

/** Eine ersetzte Adresse beim Zurück aus dem Popup auf die Seite darunter übernehmen, bevor der Router sie liest. */
function carry(): void {
  if (!carried) return;
  const landed = state();
  if (landed.id === carried.state.id) {
    const next = { ...carried.state };
    for (const key of popupKeys(next)) delete next[key];
    for (const key of popupKeys(landed)) next[key] = landed[key];
    replaceState(next, carried.href);
    if (popupKeys(landed).length > 0) return;
  }
  carried = null;
}

const trailIndex = (id: unknown) => {
  const index = trail.findIndex((page) => page.id === id);
  return index === -1 ? trail.length : index;
};

/** Der Router kennt nur Seiten: `replace` behält offene Popups, `go(-n)` überspringt deren Einträge. */
function attach(): void {
  if (attached) return;
  attached = true;
  window.addEventListener('popstate', onPopState, true);
  const { history } = window;
  const original = { push: history.pushState.bind(history), replace: history.replaceState.bind(history), go: history.go.bind(history) };
  pushState = (next) => original.push(next, '');
  replaceState = (next, url) => original.replace(next, '', url);
  go = original.go;
  history.pushState = (data: unknown, unused: string, url?: string | URL | null) => {
    const from = state();
    trail = [...trail.slice(0, trailIndex(from.id)), { id: from.id, depth: popupKeys(from).length }, { id: toState(data).id, depth: 0 }];
    currentPage = toState(data).id;
    original.push(data, unused, url);
  };
  history.replaceState = (data: unknown, unused: string, url?: string | URL | null) => {
    const before = state();
    currentPage = toState(data).id;
    const live = popupKeys(before).filter((key) => stack.some((entry) => entry.key === key));
    if (live.length === 0) {
      original.replace(data, unused, url);
      return;
    }
    const next: Record<string, unknown> = { ...toState(data) };
    for (const key of live) next[key] = before[key];
    original.replace(next, unused, url);
    carried = { state: next, href: window.location.href };
  };
  history.go = (delta = 0) => {
    const from = state();
    const index = trailIndex(from.id);
    const between = delta < 0 ? trail.slice(Math.max(0, index + delta + 1), index) : [];
    const skipped = delta < 0 ? popupKeys(from).length + between.reduce((sum, page) => sum + page.depth, 0) : 0;
    original.go(delta - skipped - onTheWay);
  };
  // Mit offenem Popup neu geladen: es ist zu, sein Eintrag noch da.
  queueTrim();
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') attach();

function onPopState(event: PopStateEvent): void {
  if (restoring) {
    event.stopImmediatePropagation();
    arrived();
    return;
  }
  const page = state().id;
  // Innerhalb einer Seite gibt es für den Router nichts zu tun.
  if (page !== undefined && page === currentPage) event.stopImmediatePropagation();
  currentPage = page;
  const gone = stack.filter((entry) => !waiting.has(entry) && pageOf.get(entry) === page && !hasKey(entry.key));
  asking = true;
  while (gone.length > 0) {
    const top = gone[gone.length - 1]!;
    if (top.onBack() === false) break;
    gone.pop();
    const index = stack.indexOf(top);
    if (index !== -1) stack.splice(index, 1);
  }
  asking = false;
  if (gone.length > 0) {
    // Abgelehnt: wieder nach vorn, bevor der Router etwas merkt.
    event.stopImmediatePropagation();
    restoring = true;
    travel(gone.length);
    return;
  }
  carry();
  arrived();
}

export function openPopupEntry(entry: PopupHistoryEntry): void {
  attach();
  stack.push(entry);
  write(entry);
}

/** Die App hat geschlossen: den Eintrag still mit abbauen. */
export function removePopupEntry(entry: PopupHistoryEntry): void {
  const index = stack.indexOf(entry);
  if (index === -1) return;
  stack.splice(index, 1);
  if (!waiting.delete(entry) && hasKey(entry.key)) queueTrim();
}

/**
 * Wartet, bis das Schließen von Popups im Verlauf angekommen ist. Vor einem Seitenwechsel direkt nach dem Schließen,
 * sonst nähme der Rücksprung die neue Seite wieder weg.
 */
export async function popupHistorySettled(): Promise<void> {
  // Erst rendert React das Schließen, dann springt der Verlauf.
  await new Promise((resolve) => setTimeout(resolve, 0));
  while (travelling != null) await new Promise((resolve) => setTimeout(resolve, 10));
}

/** Nur für Tests. */
export function resetPopupHistoryForTests(): void {
  stack.length = 0;
  waiting.clear();
  trail = [];
  trimQueued = false;
  if (travelling != null) clearTimeout(travelling);
  travelling = null;
  onTheWay = 0;
  currentPage = undefined;
  restoring = false;
  asking = false;
  attached = false;
  carried = null;
}
