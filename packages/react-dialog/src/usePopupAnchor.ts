import { useLayoutEffect, useState, type RefObject } from 'react';
import { resolveAnchoredPosition, type AnchorRect } from './anchoredPosition.js';

/** Klickstelle (Fensterkoordinaten) oder Element, an dem ein Popup als Menü erscheint. */
export type VeitPopupAnchor = { x: number; y: number } | HTMLElement;

function anchorRect(anchor: VeitPopupAnchor): AnchorRect {
  if ('getBoundingClientRect' in anchor) {
    const r = anchor.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }
  return { x: anchor.x, y: anchor.y, width: 0, height: 0 };
}

/** Lage neben dem Anker; `null`, solange noch nicht gemessen ist. */
export function usePopupAnchor(anchor: VeitPopupAnchor | null, panelRef: RefObject<HTMLDivElement | null>) {
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (anchor == null || !panel) {
      setPosition(null);
      return;
    }
    const place = () => {
      const next = resolveAnchoredPosition(
        anchorRect(anchor),
        { width: panel.offsetWidth, height: panel.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      setPosition((cur) => (cur && cur.left === next.left && cur.top === next.top ? cur : next));
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(panel);
    window.addEventListener('resize', place);
    return () => {
      resize.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [anchor, panelRef]);
  return position;
}
