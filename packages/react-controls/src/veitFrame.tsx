import { createContext, useContext, type ReactNode } from 'react';

const VeitFrameContext = createContext(false);

/**
 * Markiert einen Bereich, der schon einen Rahmen zeichnet (z. B. den Inhalt von `VeitPanel`). Bausteine darin
 * (`VeitDataTable`, `VeitEmptyState variant="framed"`) zeichnen dann keinen eigenen Rahmen (Grundregel 2: eine
 * Rahmenebene).
 */
export function VeitFrameProvider({ children, framed = true }: { children: ReactNode; framed?: boolean }) {
  return <VeitFrameContext.Provider value={framed}>{children}</VeitFrameContext.Provider>;
}

/** `true`, wenn ein Baustein darüber schon einen Rahmen zeichnet. */
export function useVeitInFrame(): boolean {
  return useContext(VeitFrameContext);
}
