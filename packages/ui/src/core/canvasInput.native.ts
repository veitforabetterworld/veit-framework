import { useRef, type ComponentRef, type RefObject } from 'react';
import type { GestureResponderEvent, GestureResponderHandlers, View } from 'react-native';
import type { VeitPoint } from '../logic/canvasGestures.js';
import type { CanvasInput } from './canvasInput.js';

export function useCanvasInput(_ref: RefObject<ComponentRef<typeof View> | null>, latest: RefObject<CanvasInput>): GestureResponderHandlers {
  const origin = useRef({ x: 0, y: 0 });
  const down = useRef(new Map<number, VeitPoint>()).current;
  const read = ({ nativeEvent }: GestureResponderEvent) => {
    const input = latest.current;
    const now = new Map(nativeEvent.touches.map((touch) => [Number(touch.identifier), { x: touch.pageX - origin.current.x, y: touch.pageY - origin.current.y }]));
    for (const [id, point] of down) {
      if (now.has(id)) continue;
      down.delete(id);
      input.up(id, point);
    }
    for (const [id, point] of now) {
      const before = down.get(id);
      down.set(id, point);
      if (!before) input.down(id, 'touch', point, 0, false);
      else if (before.x !== point.x || before.y !== point.y) input.move(id, point);
    }
  };
  return {
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: ({ nativeEvent }) => {
      // Der Inhalt fängt keine Finger, `location` bezieht sich also immer auf die Fläche.
      origin.current = { x: nativeEvent.pageX - nativeEvent.locationX, y: nativeEvent.pageY - nativeEvent.locationY };
    },
    onResponderStart: read,
    onResponderMove: read,
    onResponderEnd: read,
    onResponderTerminate: () => {
      for (const id of down.keys()) latest.current.cancel(id);
      down.clear();
    },
  };
}
