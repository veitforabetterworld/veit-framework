import { useEffect, useRef, type RefObject } from 'react';

/** Loslassen: diese Strecke (px) oder dieser Anteil der Höhe schließt auch ohne Schwung. */
const CLOSE_MIN_PX = 88;
const CLOSE_RATIO = 0.26;
/** Schwung beim Loslassen (px/ms): abwärts schließt immer, kräftig aufwärts bricht ab. */
const FLING_CLOSE = 0.52;
const FLING_CANCEL = -0.42;
const SNAP_MS = 240;

/**
 * Herunterwischen schließt: das Panel folgt dem Finger, am Kopf immer, im Inhalt nur, wenn er ganz oben steht. Eigene
 * Listener mit `passive: false`, sonst scrollt iOS die Seite mit.
 */
export function usePopupSwipe({
  enabled,
  onDismiss,
  panelRef,
  headerRef,
  bodyRef,
}: {
  enabled: boolean;
  onDismiss: () => void;
  panelRef: RefObject<HTMLDivElement | null>;
  headerRef: RefObject<HTMLDivElement | null>;
  bodyRef: RefObject<HTMLDivElement | null>;
}): void {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const panel = panelRef.current;
    const header = headerRef.current;
    const body = bodyRef.current;
    if (!enabled || !panel || !header || !body) return;

    let startX = 0;
    let startY = 0;
    let offset = 0;
    let velocity = 0;
    let lastY = 0;
    let lastT = 0;
    let dragging = false;
    let snapTimer = 0;

    const move = (px: number, animated: boolean) => {
      offset = px;
      panel.style.transition = animated ? `transform ${SNAP_MS}ms cubic-bezier(0.32, 0.72, 0, 1)` : 'none';
      panel.style.transform = `translateY(${px}px)`;
    };
    const reset = () => {
      window.clearTimeout(snapTimer);
      offset = 0;
      panel.style.transform = '';
      panel.style.transition = '';
    };
    const begin = (touch: Touch) => {
      startX = touch.clientX;
      startY = touch.clientY;
      dragging = false;
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length === 1) begin(event.touches[0]!);
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch || event.touches.length !== 1) return;
      if (event.currentTarget === body && body.scrollTop > 0) {
        if (dragging) reset();
        begin(touch);
        return;
      }
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (dy <= 0 || Math.abs(dy) < Math.max(6, Math.abs(dx) * 0.82)) return;
      const now = performance.now();
      if (dragging) {
        velocity = (touch.clientY - lastY) / Math.max(4, now - lastT);
      } else {
        dragging = true;
        velocity = 0;
        window.clearTimeout(snapTimer);
      }
      lastY = touch.clientY;
      lastT = now;
      event.preventDefault();
      move(dy, false);
    };
    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      const threshold = Math.max(CLOSE_MIN_PX, panel.offsetHeight * CLOSE_RATIO);
      if (velocity > FLING_CANCEL && (velocity >= FLING_CLOSE || offset >= threshold)) {
        reset();
        onDismissRef.current();
        return;
      }
      move(0, true);
      snapTimer = window.setTimeout(reset, SNAP_MS + 20);
    };

    const targets = [header, body];
    for (const el of targets) {
      el.addEventListener('touchstart', onStart, { passive: true });
      el.addEventListener('touchmove', onMove, { passive: false });
      el.addEventListener('touchend', onEnd);
      el.addEventListener('touchcancel', onEnd);
    }
    return () => {
      reset();
      for (const el of targets) {
        el.removeEventListener('touchstart', onStart);
        el.removeEventListener('touchmove', onMove);
        el.removeEventListener('touchend', onEnd);
        el.removeEventListener('touchcancel', onEnd);
      }
    };
  }, [enabled, panelRef, headerRef, bodyRef]);
}
