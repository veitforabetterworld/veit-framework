import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Ungespeicherte Änderungen eines Formulars, `dirty` für `VeitPopup`. Der Ausgangswert gilt neu, sobald sich `resetDeps`
 * ändern (anderer Datensatz, geöffnet); `commitBaseline` nur, wenn das Popup nach dem Speichern offen bleibt.
 */
export function useVeitPopupForm<T>({ draft, resolveBaseline, resetDeps = [], track = true, equals = same }: { draft: T; resolveBaseline: () => T; resetDeps?: readonly unknown[]; track?: boolean; equals?: (a: T, b: T) => boolean }) {
  const [baseline, setBaseline] = useState(resolveBaseline);
  const latest = useRef(draft);
  latest.current = draft;
  useEffect(() => {
    if (track) setBaseline(resolveBaseline());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resetDeps steuern das Zurücksetzen
  }, [track, ...resetDeps]);
  const dirty = useMemo(() => !equals(draft, baseline), [draft, baseline, equals]);
  const commitBaseline = useCallback(() => setBaseline(latest.current), []);
  return { baseline, setBaseline, dirty, commitBaseline };
}
