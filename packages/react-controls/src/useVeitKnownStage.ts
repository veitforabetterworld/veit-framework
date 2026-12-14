import { useVeitContainerStageContext } from './useVeitContainerStage.js';
import type { VeitContainerStage } from './veitContainerStage.js';
import { useVeitPageMain } from './veitPageAside.js';

/**
 * Bekannte Containerstufe ohne eigene Messung: die der Hauptspalte einer `VeitPage`, sonst die des nächsten
 * `VeitContainerStageProvider` (`VeitToolShell`, `VeitWorkspace`). `null`, wenn keine bekannt ist; kleine Bausteine
 * (Leerzustand, Kennzahl) bleiben dann, wie sie sind.
 */
export function useVeitKnownStage(): VeitContainerStage | null {
  const main = useVeitPageMain();
  const inherited = useVeitContainerStageContext();
  return main?.stage ?? inherited;
}
