import { createContext, useContext, type ReactNode } from 'react';

const VeitPageAsideContext = createContext<boolean | null>(null);

/**
 * Gesetzt von `VeitPage` um den Inhalt von `aside`: `true`, solange die Begleitspalte neben dem Inhalt steht, `false`,
 * wenn sie darüber/darunter steht. Bausteine wie `VeitFilterBar layout="aside"` richten sich danach.
 */
export function VeitPageAsideProvider({ beside, children }: { beside: boolean; children: ReactNode }) {
  return <VeitPageAsideContext.Provider value={beside}>{children}</VeitPageAsideContext.Provider>;
}

/** `true` in der Begleitspalte einer `VeitPage`, die neben dem Inhalt steht; `false` außerhalb oder darüber/darunter. */
export function useVeitPageAsideBeside(): boolean {
  return useContext(VeitPageAsideContext) ?? false;
}
