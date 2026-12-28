import { useEffect, useId, useRef } from 'react';
import { openPopupEntry, popupHistoryKey, removePopupEntry, type PopupHistoryEntry } from '../popup/popupHistory.js';

/** Jedes offene Popup und Panel hat einen Eintrag im Browser-Verlauf, siehe `popupHistory.ts`. */
export function useVeitBack(active: boolean, onBack: () => boolean | void): void {
  const id = useId();
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    // Der Verlauf fragt erst (`guard`) und schließt dann; `onBack` macht beides in einem.
    const entry: PopupHistoryEntry = {
      key: popupHistoryKey(id),
      url: false,
      guard: () => latest.current() === false,
      close: () => undefined,
    };
    openPopupEntry(entry);
    return () => removePopupEntry(entry);
  }, [active, id]);
}
