import { useCallback, useEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

import { VEIT_DND_TOUCH_TOLERANCE_PX, VEIT_LONG_PRESS_MS } from './constants.js';
import { veitLongPressArmed, veitLongPressMoved } from './veitLongPress.js';

export type VeitLongPressBind = {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  /** Schluckt den Klick nach einem langen Drücken (kein zusätzliches Öffnen). */
  onClickCapture: (event: ReactMouseEvent<HTMLElement>) => void;
  /** Unterdrückt das Kontextmenü des Browsers, solange langes Drücken aktiv ist. */
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
};

/**
 * Langes Drücken mit Finger oder Stift (z. B. Auswahl in einer Liste starten). Haltezeit und Toleranz sind fest
 * (`VEIT_LONG_PRESS_MS`, `VEIT_DND_TOUCH_TOLERANCE_PX`); bewegt sich der Finger weiter, scrollt er und es passiert
 * nichts. Ohne `onLongPress` liefert der Hook `null` (nichts zu binden).
 */
export function useVeitLongPress(onLongPress: (() => void) | undefined): VeitLongPressBind | null {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const callback = useRef(onLongPress);
  callback.current = onLongPress;

  const clear = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  const enabled = onLongPress != null;
  if (!enabled) return null;

  return {
    onPointerDown: (event) => {
      fired.current = false;
      if (!veitLongPressArmed(event.pointerType)) return;
      start.current = { x: event.clientX, y: event.clientY };
      timer.current = setTimeout(() => {
        timer.current = null;
        fired.current = true;
        callback.current?.();
      }, VEIT_LONG_PRESS_MS);
    },
    onPointerMove: (event) => {
      if (start.current && veitLongPressMoved(start.current, { x: event.clientX, y: event.clientY }, VEIT_DND_TOUCH_TOLERANCE_PX)) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onClickCapture: (event) => {
      if (!fired.current) return;
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu: (event) => {
      if (start.current != null || fired.current) event.preventDefault();
    },
  };
}
