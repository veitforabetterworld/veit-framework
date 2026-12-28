import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/**
 * Zurück gehört dem, was zuletzt aufging: Zurück-Taste auf Android, Zurück im Browser (`useVeitBack.web.ts`).
 * `onBack` gibt `false` zurück, wenn es offen bleibt (ungespeicherte Änderungen, ein Schritt zurück im Assistenten).
 */
export function useVeitBack(active: boolean, onBack: () => boolean | void): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current();
      return true;
    });
    return () => subscription.remove();
  }, [active]);
}
