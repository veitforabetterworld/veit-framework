import { useRef, type RefObject } from 'react';

import { useVeitFit } from './useVeitFit.js';
import { veitWidthAtLeast } from './veitContainerStage.js';

const NO_PARTS: readonly never[] = [];

/**
 * Feste Einzelgrenze eines Bausteins, gemessen am eigenen Container (`useVeitFit` ohne Messkopien): `atLeast` ist
 * `true`, sobald die Innenbreite des Elements hinter `ref` mindestens `minPx` beträgt (8 px Hysterese abwärts wie bei
 * den Containerstufen). Vor der ersten Messung `false`. `minPx` ist eine Framework-Konstante des Bausteins, kein Prop.
 */
export function useVeitWidthAtLeast<E extends HTMLElement = HTMLDivElement>(
  minPx: number,
): { ref: RefObject<E | null>; atLeast: boolean } {
  const last = useRef(false);
  const { level, rootRef } = useVeitFit<never, boolean>({
    parts: NO_PARTS,
    resolve: ({ available }) => veitWidthAtLeast(available, minPx, last.current),
    initial: false,
    deps: [minPx],
  });
  last.current = level;
  return { ref: rootRef as RefObject<E | null>, atLeast: level };
}
