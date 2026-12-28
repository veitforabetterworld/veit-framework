import { createContext, useContext, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/** `false` auf Seiten, die unter einer anderen liegen (setzt `@veit/app`). */
export const VeitPageActive = createContext(true);

/**
 * Zurück gehört dem, was zuletzt aufging: Zurück-Taste auf Android, Zurück im Browser (`useVeitBack.web.ts`).
 * `onBack` gibt `false` zurück, wenn es offen bleibt (ungespeicherte Änderungen, ein Schritt zurück im Assistenten).
 */
export function useVeitBack(active: boolean, onBack: () => boolean | void): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  const visible = useRef(true);
  visible.current = useContext(VeitPageActive);
  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!visible.current) return false;
      latest.current();
      return true;
    });
    return () => subscription.remove();
  }, [active]);
}

/** Vor einem Seitenwechsel, siehe `useVeitBack.web.ts`. */
export const veitBackSettled = async (): Promise<void> => undefined;
