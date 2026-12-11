import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';

import { mergeVeitDockInsets, sameVeitDockInset, VEIT_DOCK_INSET_NONE, type VeitDockInset } from './veitDock.js';

type Registry = {
  inset: VeitDockInset;
  report: (id: string, inset: VeitDockInset | null) => void;
};

const VeitDockInsetContext = createContext<Registry | null>(null);

/**
 * Sammelt, was schwebende Panels (`VeitDockPanel` über einer Fläche) verdecken, und reicht es an alles darunter
 * weiter: `VeitStage` rückt seine Overlays ein, `VeitMap` nutzt es als Kamera-`padding`. `VeitWorkspace` setzt den
 * Provider selbst; von Hand nur, wenn ein Panel ohne Workspace über einer Fläche liegt.
 */
export function VeitDockInsetProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ReadonlyMap<string, VeitDockInset>>(() => new Map());
  const report = useCallback((id: string, inset: VeitDockInset | null) => {
    setEntries((prev) => {
      const current = prev.get(id);
      if (inset == null ? current == null : current != null && sameVeitDockInset(current, inset)) return prev;
      const next = new Map(prev);
      if (inset == null) next.delete(id);
      else next.set(id, inset);
      return next;
    });
  }, []);
  const merged = useMemo(() => mergeVeitDockInsets(entries.values()), [entries]);
  const stable = useRef(merged);
  if (!sameVeitDockInset(stable.current, merged)) stable.current = merged;
  const inset = stable.current;
  const value = useMemo(() => ({ inset, report }), [inset, report]);
  return <VeitDockInsetContext.Provider value={value}>{children}</VeitDockInsetContext.Provider>;
}

/**
 * Vom nächsten `VeitDockInsetProvider` verdeckter Rand der Fläche in px (`{ top, right, bottom, left }`), ohne
 * Provider überall 0. Ändert sich nur, wenn ein Panel einrastet, ein-/ausklappt oder seine Breite wechselt (nicht
 * bei jedem Bild während des Ziehens).
 */
export function useVeitDockInset(): VeitDockInset {
  return useContext(VeitDockInsetContext)?.inset ?? VEIT_DOCK_INSET_NONE;
}

/** Meldet den verdeckten Rand eines Panels (`null` = verdeckt nichts). Intern für `VeitDockPanel`. */
export function useVeitDockInsetReport(inset: VeitDockInset | null): void {
  const registry = useContext(VeitDockInsetContext);
  const id = useId();
  const report = registry?.report;
  const top = inset?.top ?? -1;
  const right = inset?.right ?? -1;
  const bottom = inset?.bottom ?? -1;
  const left = inset?.left ?? -1;
  useEffect(() => {
    if (report == null) return;
    report(id, top < 0 ? null : { top, right, bottom, left });
  }, [report, id, top, right, bottom, left]);
  useEffect(() => {
    if (report == null) return;
    return () => report(id, null);
  }, [report, id]);
}
