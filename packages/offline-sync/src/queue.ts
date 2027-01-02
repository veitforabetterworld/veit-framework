import type { SyncChange, SyncFields, SyncProblem, SyncResult } from './change.js';
import type { SyncLock } from './lock.js';

/** The part of `OfflineStore` (`@veit/offline-store`) used here. */
export type SyncStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  keys(prefix?: string): Promise<string[]>;
};

export type SyncEntry<Kind extends string = string> = {
  /** Order of the changes within a scope. */
  no: number;
  change: SyncChange<Kind>;
  /** The whole object as the person saw it, to create it again or to name it in a list. */
  object?: SyncFields;
  /** Was sent at least once: the server may have it already, so nothing is merged into it any more. */
  tried?: true;
  /** Applied with this revision; stays until the copy on the device has it, so nothing flickers. */
  revision?: number;
  /** Waits for a decision of the person. */
  problem?: SyncProblem;
};

export type NewChange<Kind extends string = string> = { change: SyncChange<Kind>; object?: SyncFields };

/** Merges a new change into the last one of the same object, or returns null if it has to stay on its own. */
function fold<Kind extends string>(last: SyncEntry<Kind>, next: NewChange<Kind>): NewChange<Kind> | 'nothing' | null {
  const [a, b] = [last.change, next.change];
  if (a.op === 'delete' || b.op === 'create') return null;
  if (b.op === 'delete') {
    if (a.op === 'create') return 'nothing';
    return { change: { ...b, base: { ...b.base, ...a.base } }, object: last.object };
  }
  if (a.op === 'create') return { change: { ...a, fields: { ...a.fields, ...b.fields } } };
  return { change: { ...a, fields: { ...a.fields, ...b.fields }, base: { ...b.base, ...a.base } }, object: last.object };
}

/** Adds changes to the waiting ones of a scope. */
export function addChanges<Kind extends string>(entries: readonly SyncEntry<Kind>[], added: readonly NewChange<Kind>[]): SyncEntry<Kind>[] {
  const out = [...entries];
  // Keyed, because an import adds thousands at once.
  const last = new Map<string, number>();
  const keyOf = ({ kind, id }: { kind: string; id: number }) => `${kind}/${id}`;
  out.forEach((entry, index) => last.set(keyOf(entry.change), index));
  const gone = new Set<number>();
  let no = out.reduce((max, entry) => Math.max(max, entry.no), 0);
  for (const next of added) {
    const key = keyOf(next.change);
    const index = last.get(key);
    const before = index === undefined ? undefined : out[index];
    const open = before && !before.tried && before.revision === undefined && !before.problem;
    const merged = open ? fold(before, next) : null;
    if (merged === 'nothing') {
      gone.add(index!);
      last.delete(key);
    } else if (merged) {
      out[index!] = { no: before!.no, ...merged };
    } else {
      last.set(key, out.length);
      out.push({ no: ++no, ...next });
    }
  }
  return gone.size > 0 ? out.filter((_, index) => !gone.has(index)) : out;
}

export const isWaiting = (entry: SyncEntry) => entry.revision === undefined && !entry.problem;

export type SyncSend<Kind extends string> = (scope: string, changes: SyncChange<Kind>[]) => Promise<{ revision: number; results: SyncResult[] }>;

export type SyncQueue<Kind extends string> = {
  /** Entries of a scope as last read, for rendering (`useSyncExternalStore`). */
  peek(scope: string): readonly SyncEntry<Kind>[];
  load(scope: string): Promise<readonly SyncEntry<Kind>[]>;
  /** What was read so far, by scope. */
  all(): ReadonlyMap<string, readonly SyncEntry<Kind>[]>;
  /** Scopes with waiting changes or open questions. */
  scopes(): Promise<string[]>;
  add(scope: string, changes: readonly NewChange<Kind>[]): Promise<void>;
  /** Sends everything that waits. Throws the error of `send`; the changes stay. Returns notes of the server. */
  flush(scope: string): Promise<{ sent: number; notes: string[] }>;
  /** The copy on the device now has this revision. */
  settle(scope: string, revision: number): Promise<void>;
  /** Takes entries out, e.g. after a decision, and adds what follows from it. */
  replace(scope: string, numbers: readonly number[], changes?: readonly NewChange<Kind>[]): Promise<void>;
  subscribe(listener: () => void): () => void;
  /** Forget what was read, e.g. after another person signed in. */
  reset(): void;
};

/** Typed here, because servers use this package without the types of the browser. */
type Channel = { postMessage(data: unknown): void; onmessage: ((event: { data: { name: string; scope: string } }) => void) | null; unref?(): void };

const PREFIX = 'pending/';
const EMPTY: readonly never[] = [];

export function createSyncQueue<Kind extends string>({ store, name, lock, send, chunk = 200 }: {
  store: () => SyncStore;
  /** Distinguishes people on the same device. */
  name: () => string;
  lock: SyncLock;
  send: SyncSend<Kind>;
  /** Changes per request. */
  chunk?: number;
}): SyncQueue<Kind> {
  type Entries = readonly SyncEntry<Kind>[];
  const known = new Map<string, Entries>();
  const listeners = new Set<() => void>();
  const Broadcast = (globalThis as unknown as { BroadcastChannel?: new (name: string) => Channel }).BroadcastChannel;
  const channel = Broadcast ? new Broadcast('veit-offline-sync') : null;
  // Only Node keeps running because of an open channel.
  channel?.unref?.();
  const notify = () => listeners.forEach((listener) => listener());
  const read = async (scope: string): Promise<Entries> => {
    const text = await store().get(PREFIX + scope);
    return text ? (JSON.parse(text) as Entries) : EMPTY;
  };
  const load = async (scope: string) => {
    const before = known.get(scope);
    const entries = await read(scope);
    // A change of this tab may have been faster.
    if (known.get(scope) !== before) return known.get(scope)!;
    known.set(scope, entries);
    if (entries.length > 0 || (before?.length ?? 0) > 0) notify();
    return entries;
  };
  if (channel) {
    channel.onmessage = ({ data }) => {
      if (data.name === name()) void load(data.scope).catch(() => undefined);
    };
  }
  const change = (scope: string, edit: (entries: Entries) => Entries) =>
    lock(`${name()}/${PREFIX}${scope}`, async () => {
      const before = await read(scope);
      const entries = edit(before);
      if (entries === before) return;
      if (entries.length === 0) await store().delete(PREFIX + scope);
      else await store().set(PREFIX + scope, JSON.stringify(entries));
      known.set(scope, entries);
      channel?.postMessage({ name: name(), scope });
      notify();
    });
  return {
    peek: (scope) => known.get(scope) ?? EMPTY,
    load,
    all: () => known,
    scopes: async () => (await store().keys(PREFIX)).map((key) => key.slice(PREFIX.length)),
    add: (scope, changes) => (changes.length === 0 ? Promise.resolve() : change(scope, (entries) => addChanges(entries, changes))),
    flush: (scope) =>
      lock(`${name()}/flush/${scope}`, async () => {
        const notes: string[] = [];
        let sent = 0;
        for (;;) {
          const batch = (await read(scope)).filter(isWaiting).slice(0, chunk);
          if (batch.length === 0) return { sent, notes };
          const numbers = new Set(batch.map(({ no }) => no));
          let sending: SyncChange<Kind>[] = [];
          await change(scope, (entries) => {
            const now = entries.filter((entry) => numbers.has(entry.no));
            sending = now.map((entry) => entry.change);
            now.forEach((entry, index) => (batch[index] = entry));
            batch.length = now.length;
            return entries.map((entry) => (numbers.has(entry.no) && !entry.tried ? { ...entry, tried: true as const } : entry));
          });
          if (sending.length === 0) continue;
          const { revision, results } = await send(scope, sending);
          const byNo = new Map(batch.map((entry, index) => [entry.no, results[index]]));
          await change(scope, (entries) =>
            entries.map((entry) => {
              const result = byNo.get(entry.no);
              if (!result) return entry;
              if (result.status !== 'ok') return { ...entry, problem: result };
              if (result.note) notes.push(result.note);
              return { ...entry, revision };
            }),
          );
          sent += sending.length;
        }
      }),
    settle: (scope, revision) =>
      change(scope, (entries) => (entries.some((entry) => entry.revision !== undefined && entry.revision <= revision) ? entries.filter((entry) => entry.revision === undefined || entry.revision > revision) : entries)),
    replace: (scope, numbers, changes = []) =>
      change(scope, (entries) => addChanges(entries.filter((entry) => !numbers.includes(entry.no)), changes)),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    reset: () => {
      known.clear();
      notify();
    },
  };
}

/**
 * „Take mine" for a problem: the change to send again. An object deleted meanwhile is created anew with `freshId`.
 * Null if there is nothing to send (refused changes can only be discarded).
 */
export function insist<Kind extends string>(entry: SyncEntry<Kind>, freshId?: number): NewChange<Kind> | null {
  const { change, problem, object } = entry;
  if (problem?.status === 'conflict') {
    if (change.op === 'delete') return { change: { ...change, base: problem.theirs }, object };
    if (change.op === 'create') return null;
    const fields = Object.fromEntries(Object.entries(change.fields).filter(([field]) => field in problem.theirs));
    return { change: { ...change, fields, base: problem.theirs }, object };
  }
  if (problem?.status === 'gone' && change.op === 'patch' && freshId !== undefined) {
    const { id: _, ...fields } = { ...object, ...change.fields } as SyncFields;
    return { change: { kind: change.kind, id: freshId, op: 'create', fields } };
  }
  return null;
}
