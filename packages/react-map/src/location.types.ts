import type { VeitMapPosition } from './locationLogic.js';

export type DeviceLocation = {
  current: () => Promise<VeitMapPosition | 'denied' | null>;
  /** Beide liefern eine Funktion zum Beenden. */
  watch: (onPosition: (position: VeitMapPosition) => void, onDenied: () => void) => () => void;
  watchHeading: (onHeading: (degrees: number) => void) => () => void;
};
