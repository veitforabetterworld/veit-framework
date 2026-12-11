import { useEffect, useId, useRef } from 'react';

import {
  dialogHistoryPush,
  dialogHistoryRemove,
  dialogHistorySuppressNextPopstate,
  historyStateHasDialogMarker,
  veitDialogHistoryStateKey,
  type HistoryCloseFn,
} from './dialogHistory.js';

/**
 * Browser-Zurück für eine Ebenen-Tiefe (Drill-in-Stapel in `VeitDockPanel`): Jede Ebene über der Wurzel bekommt einen
 * Verlaufseintrag im selben Stapel wie die Dialoge (`historyMode`). Zurück im Browser ruft `onBack` (der Host nimmt
 * eine Ebene weg); geht der Host selbst zurück (Zurück-Knopf, Auswahl gewechselt), werden die Einträge mit
 * `history.go(-n)` still mit abgebaut. Ein Dialog über dem Panel schließt bei Zurück zuerst.
 *
 * `onBack` muss die Tiefe um eins verringern; sonst stimmt der Verlauf nicht mehr mit dem Stapel überein.
 */
export function useVeitHistoryDepth(depth: number, onBack: (() => void) | undefined, enabled = true): void {
  const reactId = useId();
  const keyBase = veitDialogHistoryStateKey(reactId, 'veit_depth');
  const closes = useRef<{ close: HistoryCloseFn; key: string }[]>([]);
  const pendingPops = useRef(0);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const target = enabled && onBack != null ? Math.max(0, Math.floor(depth)) : 0;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const list = closes.current;
    while (list.length < target) {
      const key = `${keyBase}_${list.length + 1}`;
      const close: HistoryCloseFn = () => {
        pendingPops.current += 1;
        onBackRef.current?.();
      };
      list.push({ close, key });
      dialogHistoryPush(close, key, 'push');
    }
    if (list.length > target) {
      const removed = list.splice(target);
      const popped = Math.min(removed.length, pendingPops.current);
      pendingPops.current -= popped;
      const rest = removed.slice(0, removed.length - popped);
      for (const entry of rest) dialogHistoryRemove(entry.close);
      const top = rest[rest.length - 1];
      if (top != null && historyStateHasDialogMarker(top.key)) {
        dialogHistorySuppressNextPopstate();
        window.history.go(-rest.length);
      }
    }
  }, [target, keyBase]);

  const unmountTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (unmountTimer.current != null) clearTimeout(unmountTimer.current);
    unmountTimer.current = null;
    return () => {
      // Beim Aushängen (z. B. Seitenwechsel) nur aus dem Stapel nehmen: ein `history.back()` würde die Navigation
      // zurückdrehen. Verzögert, damit das doppelte Einhängen im StrictMode die Einträge behält.
      unmountTimer.current = setTimeout(() => {
        for (const entry of closes.current) dialogHistoryRemove(entry.close);
        closes.current = [];
        pendingPops.current = 0;
      }, 0);
    };
  }, []);
}
