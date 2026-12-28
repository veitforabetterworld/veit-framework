import { Marker } from '@maplibre/maplibre-react-native';
import type { VeitMapLngLat } from '@veit/map';
import { VeitPressable } from '@veit/ui';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { useNativeMap } from './MapSurface.native.js';
import type { VeitMapMarkerProps } from './marker.types.js';

/** Wie im Browser; siehe `VeitMapMarker.tsx`. */
export function VeitMapMarker({ position, label, anchor = 'center', onPress, onMove, onDrag, children }: VeitMapMarkerProps) {
  const map = useNativeMap();
  const [shift] = useState(() => new Animated.ValueXY());
  const latest = useRef({ position, onPress, onMove, onDrag });
  latest.current = { position, onPress, onMove, onDrag };
  const [lng, lat] = position;
  // Nach dem Ziehen bleibt der Versatz, bis die neue Stelle ankommt.
  useEffect(() => shift.setValue({ x: 0, y: 0 }), [shift, lng, lat]);

  const [drag] = useState(() => {
    const placeAt = async (dx: number, dy: number): Promise<VeitMapLngLat | null> => {
      const view = map.current;
      if (!view) return null;
      const [x, y] = await view.project(latest.current.position);
      return (await view.unproject([x + dx, y + dy])) as VeitMapLngLat;
    };
    let asking = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.onMove !== undefined,
      onMoveShouldSetPanResponder: () => latest.current.onMove !== undefined,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, { dx, dy }) => {
        shift.setValue({ x: dx, y: dy });
        if (asking || !latest.current.onDrag) return;
        asking = true;
        void placeAt(dx, dy).then((at) => {
          asking = false;
          if (at) latest.current.onDrag?.(at);
        });
      },
      onPanResponderRelease: (_, { dx, dy }) => {
        if (Math.hypot(dx, dy) < 4) {
          shift.setValue({ x: 0, y: 0 });
          latest.current.onPress?.();
          return;
        }
        void placeAt(dx, dy).then((at) => at && latest.current.onMove?.(at));
      },
      onPanResponderTerminate: () => shift.setValue({ x: 0, y: 0 }),
    });
  });

  return (
    <Marker lngLat={position} anchor={anchor}>
      {onMove ? (
        <Animated.View {...drag.panHandlers} accessible accessibilityLabel={label} style={{ transform: shift.getTranslateTransform() }}>
          {children}
        </Animated.View>
      ) : onPress ? (
        <VeitPressable label={label} onPress={onPress}>
          {children}
        </VeitPressable>
      ) : (
        <View pointerEvents="none">{children}</View>
      )}
    </Marker>
  );
}
