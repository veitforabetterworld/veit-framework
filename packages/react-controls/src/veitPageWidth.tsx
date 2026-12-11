import { createContext, useContext, type ReactNode } from 'react';

export type VeitPageWidth = 'compact' | 'narrow' | 'default' | 'wide' | 'full';

/** Höchstbreite je Seitenbreite (Klassen für einen zentrierten Inhalt mit `mx-auto w-full`). */
export const VEIT_PAGE_WIDTH_CLASS: Record<VeitPageWidth, string> = {
  compact: 'max-w-xl',
  narrow: 'max-w-3xl',
  default: 'max-w-6xl',
  wide: 'max-w-7xl',
  full: '',
};

const VeitPageWidthContext = createContext<VeitPageWidth | null>(null);

/**
 * Gibt Seiten darunter ihre Breite vor (z. B. `VeitAdminLayout width`): `VeitPage` ohne eigenes `width` nimmt sie,
 * damit Reiter und Inhalt gleich breit sind.
 */
export function VeitPageWidthProvider({ width, children }: { width: VeitPageWidth; children: ReactNode }) {
  return <VeitPageWidthContext.Provider value={width}>{children}</VeitPageWidthContext.Provider>;
}

/** Breite des nächsten `VeitPageWidthProvider`, sonst `null`. */
export function useVeitPageWidth(): VeitPageWidth | null {
  return useContext(VeitPageWidthContext);
}
