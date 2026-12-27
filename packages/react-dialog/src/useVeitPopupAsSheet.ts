import { useLayoutEffect, useState } from 'react';
import { popupAsSheet } from './anchoredPosition.js';

/**
 * Erscheint ein Popup als Sheet von unten? Gemessen wird die Fensterbreite (Popups hängen an `document.body`) per
 * `ResizeObserver` am Wurzelelement, mit Hysterese. Nur solange `active`; vor der ersten Messung (SSR) Sheet.
 */
export function useVeitPopupAsSheet(active: boolean): boolean {
  const [sheet, setSheet] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const root = document.documentElement;
    const update = () => setSheet((prev) => popupAsSheet(root.clientWidth, prev));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(root);
    return () => ro.disconnect();
  }, [active]);
  return sheet ?? true;
}
