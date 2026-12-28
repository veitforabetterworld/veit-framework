import { createContext, useEffect, useId, useRef } from 'react';
import { openPopupEntry, popupHistoryKey, popupHistorySettled, removePopupEntry, type PopupHistoryEntry } from '../popup/popupHistory.js';

/** Im Browser entscheidet der Verlauf, siehe `useVeitBack.ts`. */
export const VeitPageActive = createContext(true);

/** Jedes offene Popup und Panel hat einen Eintrag im Browser-Verlauf, siehe `popupHistory.ts`. */
export function useVeitBack(active: boolean, onBack: () => boolean | void): void {
  const id = useId();
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    const entry: PopupHistoryEntry = { key: popupHistoryKey(id), onBack: () => latest.current() };
    openPopupEntry(entry);
    return () => removePopupEntry(entry);
  }, [active, id]);
}

/** Vor einem Seitenwechsel: Popups, die im selben Zug schließen, haben den Verlauf erst verlassen. */
export const veitBackSettled = popupHistorySettled;
