import { createContext, useContext, type ReactNode } from 'react';

import type { VeitContainerStage } from './veitContainerStage.js';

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

/** Was die Hauptspalte einer `VeitPage` über ihren Platz weiß (`useVeitPageMain`). */
export type VeitPageMain = {
  /** Die Seite hat eine (nicht leere) Begleitspalte. */
  hasAside: boolean;
  /** Die Begleitspalte steht gerade neben der Hauptspalte (sonst darüber/darunter oder keine). */
  asideBeside: boolean;
  /**
   * Stufe der Hauptspalte: ohne Begleitspalte daneben die Stufe der Seite (gemessen an der Seite ohne ihren Rand),
   * mit Begleitspalte daneben die Stufe der Hauptspalte selbst.
   */
  stage: VeitContainerStage;
  /** Innenbreite der Hauptspalte (px, `0` vor der ersten Messung). */
  width: number;
};

const VeitPageMainContext = createContext<VeitPageMain | null>(null);

/** Gesetzt von `VeitPage` um die Hauptspalte (Kinder). */
export function VeitPageMainProvider({ value, children }: { value: VeitPageMain; children: ReactNode }) {
  return <VeitPageMainContext.Provider value={value}>{children}</VeitPageMainContext.Provider>;
}

/**
 * In der Hauptspalte einer `VeitPage`: ob die Begleitspalte daneben steht, die Stufe und die Breite der Hauptspalte,
 * z. B. um eine Karte im Inhalt auszublenden, solange sie in der Begleitspalte steht. Außerhalb einer Seite `null`.
 */
export function useVeitPageMain(): VeitPageMain | null {
  return useContext(VeitPageMainContext);
}
