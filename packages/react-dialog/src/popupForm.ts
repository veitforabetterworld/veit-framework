import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Unterscheidet sich der Entwurf vom Stand beim Öffnen? */
export function isDraftDirty<T>(draft: T, baseline: T, equals: (a: T, b: T) => boolean = (a, b) => JSON.stringify(a) === JSON.stringify(b)): boolean {
  return !equals(draft, baseline);
}

export type VeitPopupFormOptions<T> = {
  draft: T;
  /** Ausgangswert beim Öffnen und immer, wenn sich `resetDeps` ändert. */
  resolveBaseline: () => T;
  /** Wann der Ausgangswert neu gilt (anderer Datensatz, geöffnet, …). */
  resetDeps: readonly unknown[];
  /** `false`: Ausgangswert nicht nachführen. */
  track?: boolean;
  equals?: (a: T, b: T) => boolean;
};

/** Ungespeicherte Änderungen eines Formulars im Popup: `dirty` für `VeitPopup`, `commitBaseline` nach dem Speichern. */
export function useVeitPopupForm<T>({ draft, resolveBaseline, resetDeps, track = true, equals }: VeitPopupFormOptions<T>) {
  const [baseline, setBaseline] = useState(resolveBaseline);
  const latest = useRef(draft);
  latest.current = draft;
  useEffect(() => {
    if (track) setBaseline(resolveBaseline());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resetDeps steuern das Zurücksetzen
  }, [track, ...resetDeps]);
  const dirty = useMemo(() => isDraftDirty(draft, baseline, equals), [draft, baseline, equals]);
  const commitBaseline = useCallback(() => setBaseline(latest.current), []);
  return { baseline, setBaseline, dirty, commitBaseline };
}
