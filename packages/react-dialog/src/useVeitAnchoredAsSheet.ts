import { useLayoutEffect, useState } from 'react';
import { veitAnchoredAsSheet } from './anchoredPosition.js';

/**
 * Soll ein Dialog als Sheet von unten erscheinen (`variant="responsive"`; mit `anchor` statt als Popover)? Gemessen wird die Breite des Fensters, in dem
 * der Dialog liegt (sein Container: er wird in `document.body` gerendert), per `ResizeObserver` am Wurzelelement,
 * mit Hysterese. Nur solange `active`; vor der ersten Messung (SSR) Sheet.
 */
export function useVeitDialogAsSheet(active: boolean): boolean {
  const [sheet, setSheet] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const root = document.documentElement;
    const update = () => setSheet((prev) => veitAnchoredAsSheet(root.clientWidth, prev));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(root);
    return () => ro.disconnect();
  }, [active]);
  return sheet ?? true;
}

/** Wie `useVeitDialogAsSheet`, Name für Popover mit `anchor`. */
export const useVeitAnchoredAsSheet = useVeitDialogAsSheet;
