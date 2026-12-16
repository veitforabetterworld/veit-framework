/**
 * Gewählter Hintergrund im Browser: wie ihn jede App speichert, mit Prüfung gegen die vorhandenen Hintergründe und
 * Umschlüsselung alter Werte. Ohne Speicher (privater Modus, SSR) gilt `fallback`.
 */
export type BasemapPreference<T extends string = string> = {
  /** Schlüssel im Speicher, je App eigen (z. B. `plenivo_map_basemap`). */
  key: string;
  /** Erlaubte Ids; ein anderer gespeicherter Wert gilt nicht. */
  ids: readonly T[];
  fallback: T;
  /** `local` (Standard): bleibt über Sitzungen; `session`: nur in diesem Tab. */
  storage?: 'local' | 'session';
  /** Alte gespeicherte Werte → heutige Id. */
  legacy?: Readonly<Record<string, T>>;
};

function store(kind: 'local' | 'session' | undefined): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

/** Gespeicherte Id oder `null`, wenn nichts Gültiges gespeichert ist. */
export function readStoredBasemapId<T extends string>(pref: BasemapPreference<T>): T | null {
  let saved: string | null = null;
  try {
    saved = store(pref.storage)?.getItem(pref.key) ?? null;
  } catch {
    return null;
  }
  if (!saved) return null;
  if ((pref.ids as readonly string[]).includes(saved)) return saved as T;
  const mapped = pref.legacy?.[saved];
  return mapped !== undefined && pref.ids.includes(mapped) ? mapped : null;
}

/** Gespeicherte Id, sonst `fallback`. */
export function readBasemapPreference<T extends string>(pref: BasemapPreference<T>): T {
  return readStoredBasemapId(pref) ?? pref.fallback;
}

export function storeBasemapPreference<T extends string>(pref: BasemapPreference<T>, id: T): void {
  if (!pref.ids.includes(id)) return;
  try {
    store(pref.storage)?.setItem(pref.key, id);
  } catch {
    /* voll oder gesperrt: dann eben nicht merken */
  }
}
