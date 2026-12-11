import { createContext, useContext } from 'react';

/** Was `VeitWorkspace` einer Fläche (`VeitStage`) mitgibt: z. B. den Knopf „Vergrößern“ der klebenden Bühne. */
export type VeitSurfaceContextValue = {
  /** Klebende Bühne (kompakt, `stage.expandable`): Vergrößern/Verkleinern als eingebauter Overlay-Knopf. */
  expand?: { expanded: boolean; toggle: () => void; label: string };
};

export const VeitSurfaceContext = createContext<VeitSurfaceContextValue | null>(null);

export function useVeitSurfaceContext(): VeitSurfaceContextValue | null {
  return useContext(VeitSurfaceContext);
}
