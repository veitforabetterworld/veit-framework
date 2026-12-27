import { useLayoutEffect, type RefObject } from 'react';

/** Der Inhalt scrollt nur bei echtem Überlauf; ein festes `overflow-y: auto` zeigt sonst durch Rundung Geisterbalken. */
export function usePopupBodyScroll(enabled: boolean, bodyRef: RefObject<HTMLDivElement | null>): void {
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!enabled || !el) return;
    const sync = () => {
      const needs = el.scrollHeight > el.clientHeight + 2;
      el.style.overflowY = needs ? 'auto' : 'hidden';
      el.style.touchAction = needs ? 'pan-y' : '';
    };
    const later = () => queueMicrotask(sync);
    sync();
    const resize = new ResizeObserver(later);
    resize.observe(el);
    for (const child of el.children) resize.observe(child);
    const mutation = new MutationObserver(later);
    mutation.observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
    window.addEventListener('resize', sync);
    return () => {
      resize.disconnect();
      mutation.disconnect();
      window.removeEventListener('resize', sync);
      el.style.overflowY = '';
      el.style.touchAction = '';
    };
  }, [enabled, bodyRef]);
}
