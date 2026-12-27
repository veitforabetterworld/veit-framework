/**
 * Popups und Browser-Verlauf, eine Regel für alles: Jedes offene Popup (auch Menü, Vollbild, Ebene eines Panels) hat
 * einen Schlüssel in `history.state`. Bei jedem `popstate` schließt genau das, dessen Schlüssel im erreichten Eintrag
 * fehlt. Zurück am Telefon, im Browser und langes Drücken auf Zurück laufen damit gleich.
 *
 * Wie viele Einträge abzubauen sind, steht immer im aktuellen Eintrag selbst (Schlüssel geschlossener Popups am Ende).
 */
export type PopupHistoryEntry = {
  key: string;
  /** Gehört zu einem Eintrag, den die App selbst angelegt hat (`?id=…`), statt einen eigenen anzulegen. */
  url: boolean;
  close: () => void;
  /** `true` hält das Popup trotz Zurück offen (ungespeicherte Änderungen, etwas läuft). */
  guard?: () => boolean;
};

const KEY_PREFIX = 'veit_popup_';
/** Je Laden der Seite anders: `useId` zählt nach dem Neuladen von vorn, der Verlauf behält die alten Schlüssel. */
const LOAD_ID = Date.now().toString(36);
const stack: PopupHistoryEntry[] = [];
/** Warten auf ihren Eintrag, weil der Verlauf gerade springt. */
const waiting = new Set<PopupHistoryEntry>();
let trimQueued = false;
let travelling: ReturnType<typeof setTimeout> | null = null;
/** Ziel von `dismissPopupEntry`: schließt ohne Rückfrage. */
let dismissing: PopupHistoryEntry[] = [];
/** Der nächste Sprung stellt nur einen abgelehnten wieder her. */
let restoring = false;
/** Guards werden gerade gefragt: was sie öffnen, bekommt seinen Eintrag erst danach. */
let asking = false;
let attached = false;
/** Das eigentliche `history.replaceState`, siehe `attach`. */
let replaceState: (state: unknown, url?: string) => void = () => undefined;
/** Die App hat bei offenem Popup die Adresse ersetzt (Filter, Reiter): gilt nach dem Schließen auch darunter. */
let carried: { state: Record<string, unknown>; href: string } | null = null;

export function popupHistoryKey(id: string): string {
  return `${KEY_PREFIX}${LOAD_ID}_${id}`;
}

function state(): Record<string, unknown> {
  const raw: unknown = window.history.state;
  return raw != null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}
const hasKey = (key: string) => key in state();

/** Schlüssel mit eigenem Eintrag, die zu keinem offenen Popup mehr gehören und ganz oben liegen. */
function staleTail(): string[] {
  const keys = Object.entries(state()).filter(([key]) => key.startsWith(KEY_PREFIX));
  let from = keys.length;
  while (from > 0) {
    const [key, value] = keys[from - 1]!;
    if (value !== true || stack.some((entry) => entry.key === key)) break;
    from -= 1;
  }
  return keys.slice(from).map(([key]) => key);
}

function travel(delta: number): void {
  if (travelling != null) clearTimeout(travelling);
  // Ohne Ziel (Anfang des Verlaufs) kommt kein `popstate`.
  travelling = setTimeout(arrived, 600);
  window.history.go(delta);
}

function arrived(): void {
  if (travelling != null) clearTimeout(travelling);
  travelling = null;
  restoring = false;
  dismissing = [];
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
  const reuse = entry.url ? undefined : staleTail().pop();
  const next = { ...state() };
  if (reuse != null) delete next[reuse];
  next[entry.key] = entry.url ? 'url' : true;
  if (entry.url || reuse != null) replaceState(next);
  else window.history.pushState(next, '');
}

const popupKeys = (from: Record<string, unknown>) => Object.keys(from).filter((key) => key.startsWith(KEY_PREFIX));

/** Eine ersetzte Adresse beim Zurück aus dem Popup auf die Seite darunter übernehmen, bevor der Router sie liest. */
function carry(): void {
  if (!carried) return;
  const landed = state();
  // `idx` zählt React Router je Seite; Popups erben ihn. Ein anderer heißt: es ging auf eine andere Seite.
  if (landed.idx === carried.state.idx) {
    const next = { ...carried.state };
    for (const key of popupKeys(next)) delete next[key];
    for (const key of popupKeys(landed)) next[key] = landed[key];
    replaceState(next, carried.href);
    if (popupKeys(landed).some((key) => landed[key] === true)) return;
  }
  carried = null;
}

/** `replace` im Router ersetzt auch `history.state`: die Schlüssel offener Popups bleiben erhalten. */
function attach(): void {
  if (attached) return;
  attached = true;
  window.addEventListener('popstate', onPopState, true);
  const { history } = window;
  const original = history.replaceState.bind(history);
  replaceState = (next, url) => original(next, '', url);
  history.replaceState = (data: unknown, unused: string, url?: string | URL | null) => {
    const before = state();
    const live = popupKeys(before).filter((key) => stack.some((entry) => entry.key === key));
    if (live.length === 0) {
      original(data, unused, url);
      return;
    }
    const next: Record<string, unknown> = { ...(data != null && typeof data === 'object' ? data : {}) };
    for (const key of live) next[key] = before[key];
    original(next, unused, url);
    if (live.some((key) => before[key] === true)) carried = { state: next, href: window.location.href };
  };
  // Mit offenem Popup neu geladen: es ist zu, sein Eintrag noch da.
  queueTrim();
}
if (typeof window !== 'undefined') attach();

function onPopState(event: PopStateEvent): void {
  if (restoring) {
    event.stopImmediatePropagation();
    arrived();
    return;
  }
  const gone = stack.filter((entry) => !waiting.has(entry) && !hasKey(entry.key)).reverse();
  const forced = dismissing;
  asking = true;
  const held = gone.some((entry) => !forced.includes(entry) && entry.guard?.());
  asking = false;
  if (held) {
    // Abgelehnt: wieder nach vorn, bevor der Router etwas merkt.
    event.stopImmediatePropagation();
    restoring = true;
    travel(1);
    return;
  }
  for (const entry of gone) stack.splice(stack.indexOf(entry), 1);
  carry();
  arrived();
  for (const entry of gone) entry.close();
}

export function openPopupEntry(entry: PopupHistoryEntry): void {
  attach();
  // Zur Adresse gehörende liegen unter allem, was darüber geöffnet wurde.
  if (entry.url) stack.unshift(entry);
  else stack.push(entry);
  write(entry);
}

/** Die App hat geschlossen: den Eintrag still mit abbauen. */
export function removePopupEntry(entry: PopupHistoryEntry): void {
  const index = stack.indexOf(entry);
  if (index === -1) return;
  stack.splice(index, 1);
  if (waiting.delete(entry) || !hasKey(entry.key)) return;
  if (entry.url) {
    const next = { ...state() };
    delete next[entry.key];
    replaceState(next);
  } else {
    queueTrim();
  }
}

/** Schließen über den Verlauf, samt allem darüber und ohne Rückfrage. */
export function dismissPopupEntry(entry: PopupHistoryEntry): void {
  const index = stack.indexOf(entry);
  if (index === -1) {
    entry.close();
    return;
  }
  const targets = stack.slice(index);
  const direct =
    travelling != null ||
    // Die App ist inzwischen auf einem anderen Eintrag: nicht zurückdrehen.
    !hasKey(entry.key) ||
    // Mehrere Popups mit Adresse: die Adresse gehört noch dem anderen.
    (entry.url && stack.length > 1 && targets.length === 1);
  if (direct) {
    for (const target of targets.reverse()) {
      removePopupEntry(target);
      target.close();
    }
    return;
  }
  const own = popupKeys(state()).filter((key) => state()[key] === true);
  const first = own.findIndex((key) => targets.some((target) => target.key === key));
  dismissing = targets;
  travel(-((entry.url ? 1 : 0) + (first === -1 ? 0 : own.length - first)));
}

export function isOpenPopupEntry(entry: PopupHistoryEntry): boolean {
  return stack.includes(entry);
}

export function isTopPopupEntry(entry: PopupHistoryEntry): boolean {
  return stack[stack.length - 1] === entry;
}

/**
 * Wartet, bis das Schließen von Popups im Verlauf angekommen ist. Vor `navigate(…)` direkt nach dem Schließen, sonst
 * nähme der Rücksprung die neue Seite wieder weg.
 */
export async function veitPopupHistorySettled(): Promise<void> {
  // Erst rendert React das Schließen, dann springt der Verlauf.
  await new Promise((resolve) => setTimeout(resolve, 0));
  while (travelling != null) await new Promise((resolve) => setTimeout(resolve, 10));
}

/** Nur für Tests. */
export function resetPopupHistoryForTests(): void {
  stack.length = 0;
  waiting.clear();
  trimQueued = false;
  if (travelling != null) clearTimeout(travelling);
  travelling = null;
  dismissing = [];
  restoring = false;
  asking = false;
  attached = false;
  carried = null;
}
