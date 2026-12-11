import { createContext, useContext, type ReactNode } from 'react';

const VeitFilterBarChipsContext = createContext(false);

/** Umgibt den Inhalt von `chips` einer `VeitFilterBar`; Filter darin zeichnen sich als reine Chip-Reihe. */
export function VeitFilterBarChipsProvider({ children }: { children: ReactNode }) {
  return <VeitFilterBarChipsContext.Provider value>{children}</VeitFilterBarChipsContext.Provider>;
}

/**
 * `true`, wenn ein Baustein im Feld `chips` einer `VeitFilterBar` steht. Dann zeichnet er nur seine Chips (ohne
 * eigenen Rahmen und Kopf), weil die Leiste Zeile, Abstand und waagrechtes Wischen vorgibt (z. B.
 * `VeitFieldTagFilterBar`).
 */
export function useVeitFilterBarChips(): boolean {
  return useContext(VeitFilterBarChipsContext);
}
