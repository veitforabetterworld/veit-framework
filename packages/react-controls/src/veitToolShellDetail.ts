import { createContext, useContext, useLayoutEffect } from 'react';

/**
 * Ein Detail füllt den Werkzeugrahmen (z. B. `VeitSplitView` schmal in Stufe `detail`): Leisten des Rahmens
 * (Reiter, Ansicht, Zeitraum, Filter) und der schwebende Knopf treten zurück, das Detail hat seinen eigenen Kopf mit
 * Zurück. Außerhalb einer `VeitToolShell` ohne Wirkung.
 */
export const VeitToolShellDetailContext = createContext<((open: boolean) => void) | null>(null);

/** Meldet dem umgebenden Werkzeugrahmen, dass gerade ein Detail den ganzen Inhalt einnimmt. */
export function useVeitToolShellDetailFocus(open: boolean): void {
  const set = useContext(VeitToolShellDetailContext);
  useLayoutEffect(() => {
    if (!set) return;
    set(open);
    return () => set(false);
  }, [set, open]);
}
