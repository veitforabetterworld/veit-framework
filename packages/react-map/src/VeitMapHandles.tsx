import type { VeitMapLngLat } from '@veit/map';
import { useVeitUiLocale } from '@veit/ui';
import { Move } from 'lucide-react-native';
import { View } from 'react-native';
import { veitDrawSnap, type VeitDrawVertex, type VeitSnapPoint } from './drawLogic.js';
import { mapTexts } from './texts.js';
import { VeitMapMarker } from './VeitMapMarker';

export type VeitMapHandlesProps = {
  /** Stützpunkte der bearbeiteten Form. */
  points: readonly VeitMapLngLat[];
  /** Ein Stützpunkt wurde gezogen, auf Wunsch an einem Punkt gefangen. */
  onMove: (index: number, to: VeitDrawVertex) => void;
  /** Unterwegs, z. B. für die Vorschau. */
  onDrag?: (index: number, at: VeitMapLngLat) => void;
  /** Griff in der Mitte, der die ganze Form verschiebt: Strecke in Grad. */
  onMoveAll?: (delta: VeitMapLngLat) => void;
  onDragAll?: (delta: VeitMapLngLat) => void;
  snapPoints?: readonly VeitSnapPoint[];
  color: string;
};

/** Ab hier lägen die Griffe übereinander und machten die Karte langsam. */
const MAX_HANDLES = 150;

/** Griffe zum Ziehen, mit Finger und Maus gleich. Sehr viele Stützpunkte: nur der Griff in der Mitte. Nur in `VeitMap`. */
export function VeitMapHandles({ points, onMove, onDrag, onMoveAll, onDragAll, snapPoints, color }: VeitMapHandlesProps) {
  const texts = mapTexts(useVeitUiLocale());
  const center: VeitMapLngLat = [points.reduce((sum, [lng]) => sum + lng, 0) / points.length, points.reduce((sum, [, lat]) => sum + lat, 0) / points.length];
  const delta = ([lng, lat]: VeitMapLngLat): VeitMapLngLat => [lng - center[0], lat - center[1]];
  if (!points.length) return null;
  return (
    <>
      {(points.length > MAX_HANDLES ? [] : points).map((point, index) => (
        <VeitMapMarker key={index} position={point} label={texts.handle(index + 1)} onDrag={onDrag && ((at) => onDrag(index, at))} onMove={(to) => onMove(index, veitDrawSnap(to, snapPoints))}>
          <View style={{ padding: 9 }}>
            <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: color, backgroundColor: '#ffffff' }} />
          </View>
        </VeitMapMarker>
      ))}
      {onMoveAll ? (
        <VeitMapMarker position={center} label={texts.moveAll} onDrag={onDragAll && ((at) => onDragAll(delta(at)))} onMove={(to) => onMoveAll(delta(to))}>
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: color, boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)' }}>
            <Move size={20} color="#ffffff" />
          </View>
        </VeitMapMarker>
      ) : null}
    </>
  );
}
