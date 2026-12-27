import { useEffect, useId, useRef } from 'react';
import { openPopupEntry, popupHistoryKey, removePopupEntry, type PopupHistoryEntry } from './popupHistory.js';

/**
 * Browser-Zurück für eine Ebenen-Tiefe (Drill-in-Stapel in `VeitDockPanel`): Jede Ebene über der Wurzel bekommt einen
 * Verlaufseintrag im selben Stapel wie die Popups. Zurück im Browser ruft `onBack` (der Host nimmt eine Ebene weg);
 * geht der Host selbst zurück, werden die Einträge still mit abgebaut.
 *
 * `onBack` muss die Tiefe um eins verringern; sonst stimmt der Verlauf nicht mehr mit dem Stapel überein.
 */
export function useVeitHistoryDepth(depth: number, onBack: (() => void) | undefined, enabled = true): void {
  const id = useId();
  const entries = useRef<PopupHistoryEntry[]>([]);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const target = enabled && onBack != null ? Math.max(0, Math.floor(depth)) : 0;

  useEffect(() => {
    const list = entries.current;
    while (list.length < target) {
      const entry: PopupHistoryEntry = {
        key: popupHistoryKey(`${id}${list.length}`),
        url: false,
        close: () => {
          list.splice(list.indexOf(entry), 1);
          onBackRef.current?.();
        },
      };
      list.push(entry);
      openPopupEntry(entry);
    }
    for (const entry of list.splice(target).reverse()) removePopupEntry(entry);
  }, [target, id]);

  useEffect(
    () => () => {
      for (const entry of entries.current.splice(0).reverse()) removePopupEntry(entry);
    },
    [],
  );
}
