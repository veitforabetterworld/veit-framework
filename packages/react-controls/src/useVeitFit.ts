import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DependencyList, type RefObject } from 'react';

import { readContentWidth, readInnerWidth, readRowGap, sameVeitFit, type VeitFitMeasurement } from './veitFit.js';

/** `useLayoutEffect` im Browser, `useEffect` auf dem Server (keine Warnung beim SSR). */
export const useVeitIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type UseVeitFitOptions<P extends string, R> = {
  /** Namen der gemessenen Teile (Messkopien oder echte Elemente), z. B. `['brandFull', 'menu', 'actionsIcon']`. */
  parts: readonly P[];
  /**
   * Reine Funktion von den Messwerten zum Ergebnis (meist eine Stufe). Für „erste passende Stufe“ `veitFitLevels`
   * nehmen. Darf Props lesen; es gilt immer die Funktion des letzten Renderns.
   */
  resolve: (measurement: VeitFitMeasurement<P>) => R;
  /** Ergebnis vor der ersten Messung (SSR, erstes Rendern). */
  initial: R;
  /** Abweichende Messung je Teil; Standard: Breite der Messkopie, leer = `0`. Z. B. `readMinWidth` für ein Suchfeld. */
  read?: Partial<Record<P, (el: HTMLElement) => number>>;
  /** Neu auswerten, wenn sich diese Werte ändern (zusätzlich zu jeder Größenänderung von Container und Teilen). */
  deps?: DependencyList;
};

export type UseVeitFitResult<P extends string, R> = {
  /** Ergebnis der letzten Messung (`initial` bis zur ersten). */
  level: R;
  /** An den Container (die Zeile), dessen Innenbreite und column-gap zählen. */
  rootRef: RefObject<HTMLElement | null>;
  /** Callback-Ref je Teil: `<div ref={measure('menu')} className="w-max">…</div>` in `VeitMeasureHost`. */
  measure: (part: P) => (el: HTMLElement | null) => void;
};

/**
 * Passt-Messung für Leisten und Zeilen (Grundregel 1): misst Container und Teile mit `ResizeObserver` und wertet
 * `resolve` neu aus, sobald sich eine Breite ändert (auch wenn eine Messkopie neuen Inhalt bekommt). Die Messkopien
 * stehen in `VeitMeasureHost` (unsichtbar, außerhalb des Layouts) und werden in jeder Stufe einmal gerendert, damit
 * die Messung nicht vom gerade gezeigten Zustand abhängt und nichts flackert.
 */
export function useVeitFit<P extends string, R>({ parts, resolve, initial, read, deps = [] }: UseVeitFitOptions<P, R>): UseVeitFitResult<P, R> {
  const rootRef = useRef<HTMLElement | null>(null);
  const elements = useRef(new Map<P, HTMLElement>());
  const callbacks = useRef(new Map<P, (el: HTMLElement | null) => void>());
  const observer = useRef<ResizeObserver | null>(null);
  const latest = useRef({ parts, resolve, read });
  latest.current = { parts, resolve, read };
  const [level, setLevel] = useState<R>(initial);

  const update = useCallback(() => {
    const root = rootRef.current;
    if (root == null) return;
    const { parts: names, resolve: run, read: readers } = latest.current;
    const widths = {} as Record<P, number>;
    for (const name of names) {
      const el = elements.current.get(name);
      widths[name] = el == null ? 0 : (readers?.[name] ?? readContentWidth)(el);
    }
    const next = run({ available: readInnerWidth(root), gap: readRowGap(root), parts: widths });
    setLevel((prev) => (sameVeitFit(prev, next) ? prev : next));
  }, []);

  const measure = useCallback(
    (part: P) => {
      let callback = callbacks.current.get(part);
      if (callback == null) {
        callback = (el: HTMLElement | null) => {
          const prev = elements.current.get(part);
          if (prev === el) return;
          const ro = observer.current;
          if (prev != null) ro?.unobserve(prev);
          if (el != null) {
            elements.current.set(part, el);
            // Neu beobachtete Elemente meldet der ResizeObserver einmal von selbst.
            ro?.observe(el);
          } else {
            elements.current.delete(part);
            if (ro != null) update();
          }
        };
        callbacks.current.set(part, callback);
      }
      return callback;
    },
    [update],
  );

  useVeitIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (root == null || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => update());
    observer.current = ro;
    ro.observe(root);
    for (const el of elements.current.values()) ro.observe(el);
    update();
    return () => {
      ro.disconnect();
      observer.current = null;
    };
  }, [update]);

  useVeitIsomorphicLayoutEffect(() => {
    if (observer.current != null) update();
    // deps kommen vom Aufrufer (wie bei useEffect).
  }, deps);

  return { level, rootRef, measure };
}
