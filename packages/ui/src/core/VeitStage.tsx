import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { resolveVeitContainerStage, type VeitContainerStage } from '../logic/veitContainerStage.js';

export type VeitBox = { width: number; height: number };

/** Gemessene Größe einer Fläche; vor der ersten Messung `null`. */
export function useVeitMeasure(): [VeitBox | null, (event: LayoutChangeEvent) => void] {
  const [box, setBox] = useState<VeitBox | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((before) => (before && before.width === width && before.height === height ? before : { width, height }));
  }, []);
  return [box, onLayout];
}

const StageContext = createContext<VeitContainerStage | null>(null);

/**
 * Handy, Tablet oder Bildschirm (`compact`, `medium`, `wide`), gemessen an der Fläche, in der der Baustein steht, nicht
 * am Fenster: eine Seitenleiste auf dem Bildschirm verhält sich wie ein Handy.
 */
export function useVeitStage(): VeitContainerStage {
  const { width } = useWindowDimensions();
  return useContext(StageContext) ?? resolveVeitContainerStage(width);
}

export function VeitStage({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const window = useWindowDimensions();
  const [stage, setStage] = useState(() => resolveVeitContainerStage(window.width));
  return (
    <View style={style} onLayout={(event) => {
      const { width } = event.nativeEvent.layout;
      setStage((before) => resolveVeitContainerStage(width, before));
    }}>
      <StageContext.Provider value={stage}>{children}</StageContext.Provider>
    </View>
  );
}
