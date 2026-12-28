import { useEffect, type ComponentRef, type RefObject } from 'react';
import type { GestureResponderHandlers, View } from 'react-native';
import type { VeitPoint, VeitPointerKind } from '../logic/canvasGestures.js';

/** Zeiger auf einer Fläche, Punkte relativ zu ihr. */
export type CanvasInput = {
  down: (id: number, kind: VeitPointerKind, point: VeitPoint, button: number, additive: boolean) => void;
  move: (id: number, point: VeitPoint) => void;
  up: (id: number, point: VeitPoint) => void;
  cancel: (id: number) => void;
  /** Maus über der Fläche, ohne Taste; `null` beim Verlassen. */
  hover: (point: VeitPoint | null) => void;
  /** Rechtsklick oder Doppelklick. */
  context: (point: VeitPoint, kind: VeitPointerKind) => void;
  wheel: (point: VeitPoint, deltaY: number, deltaMode: number) => void;
  /** Taste, solange die Fläche den Fokus hat; `true`, wenn sie verarbeitet wurde. */
  key: (key: string) => boolean;
};

export function useCanvasInput(ref: RefObject<ComponentRef<typeof View> | null>, latest: RefObject<CanvasInput>): GestureResponderHandlers {
  useEffect(() => {
    const element = ref.current as unknown as HTMLElement;
    const at = (event: MouseEvent): VeitPoint => {
      const { left, top } = element.getBoundingClientRect();
      return { x: event.clientX - left, y: event.clientY - top };
    };
    const kind = (event: PointerEvent) => (event.pointerType === 'touch' || event.pointerType === 'pen' ? event.pointerType : 'mouse');
    let last: VeitPointerKind = 'mouse';
    const context = (event: MouseEvent) => {
      // Langes Drücken hebt an; das Kontextmenü des Browsers käme dazwischen.
      event.preventDefault();
      if (last !== 'touch') latest.current.context(at(event), last);
    };
    const on = {
      pointerdown: (event: PointerEvent) => {
        last = kind(event);
        element.setPointerCapture(event.pointerId);
        latest.current.down(event.pointerId, last, at(event), event.button, event.shiftKey || event.ctrlKey || event.metaKey);
      },
      pointermove: (event: PointerEvent) => {
        latest.current.move(event.pointerId, at(event));
        if (event.pointerType === 'mouse' && event.buttons === 0) latest.current.hover(at(event));
      },
      pointerup: (event: PointerEvent) => latest.current.up(event.pointerId, at(event)),
      pointercancel: (event: PointerEvent) => latest.current.cancel(event.pointerId),
      pointerleave: () => latest.current.hover(null),
      contextmenu: context,
      dblclick: context,
      wheel: (event: WheelEvent) => {
        event.preventDefault();
        latest.current.wheel(at(event), event.deltaY, event.deltaMode);
      },
      keydown: (event: KeyboardEvent) => {
        if (event.target === element && latest.current.key(event.key)) event.preventDefault();
      },
    };
    for (const [name, listener] of Object.entries(on)) element.addEventListener(name, listener as EventListener, { passive: false });
    element.style.touchAction = 'none';
    element.style.setProperty('-webkit-user-select', 'none');
    element.style.setProperty('user-select', 'none');
    return () => {
      for (const [name, listener] of Object.entries(on)) element.removeEventListener(name, listener as EventListener);
    };
  }, [ref, latest]);
  return {};
}
