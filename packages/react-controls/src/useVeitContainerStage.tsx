import { createContext, useContext, useRef, useState, type ReactNode, type RefObject } from 'react';

import { useVeitIsomorphicLayoutEffect } from './useVeitFit.js';
import { readInnerWidth } from './veitFit.js';
import { resolveVeitContainerStage, VEIT_CONTAINER_STAGE_INITIAL, type VeitContainerStage } from './veitContainerStage.js';

const VeitContainerStageContext = createContext<VeitContainerStage | null>(null);

/**
 * Reicht die gemessene Stufe an Kinder weiter, damit Seiten unter einem Rahmen (`VeitAdminLayout`, `VeitToolShell`,
 * `VeitWorkspace`) nicht noch einmal messen. Kinder lesen sie mit `useVeitContainerStage()` ohne Ref.
 */
export function VeitContainerStageProvider({ stage, children }: { stage: VeitContainerStage; children: ReactNode }) {
  return <VeitContainerStageContext.Provider value={stage}>{children}</VeitContainerStageContext.Provider>;
}

/** Stufe des nächsten `VeitContainerStageProvider`, sonst `null`. */
export function useVeitContainerStageContext(): VeitContainerStage | null {
  return useContext(VeitContainerStageContext);
}

/**
 * Stufen-Messung für Flächen-Layouts (Grundregel 1): `'compact'` < 700 px ≤ `'medium'` < 1100 px ≤ `'wide'`, gemessen
 * an der Innenbreite des Elements hinter `ref` (`ResizeObserver`), mit 8 px Hysterese abwärts. Grenzen sind fest.
 * Vor der ersten Messung (SSR, Thumbnail) gilt `'compact'`.
 *
 * Ohne `ref` misst der Hook nicht, sondern liest die Stufe des nächsten `VeitContainerStageProvider`
 * (ohne Provider `'compact'`).
 */
export function useVeitContainerStage(ref?: RefObject<HTMLElement | null> | null): VeitContainerStage {
  const inherited = useContext(VeitContainerStageContext);
  const [measured, setMeasured] = useState<VeitContainerStage>(VEIT_CONTAINER_STAGE_INITIAL);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const observed = useRef<HTMLElement | null>(null);

  // Ref-Ziel nach jedem Rendern abgleichen (billig, ohne Layout zu lesen): auch später eingehängte Elemente zählen.
  useVeitIsomorphicLayoutEffect(() => {
    const el = ref?.current ?? null;
    if (el !== observed.current) {
      observed.current = el;
      setTarget(el);
    }
  });

  useVeitIsomorphicLayoutEffect(() => {
    if (target == null || typeof ResizeObserver === 'undefined') return;
    const update = () => setMeasured((prev) => resolveVeitContainerStage(readInnerWidth(target), prev));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(target);
    return () => ro.disconnect();
  }, [target]);

  if (ref == null) return inherited ?? VEIT_CONTAINER_STAGE_INITIAL;
  return measured;
}

/**
 * Innenbreite (px, ohne Padding) des Elements hinter `ref`, gemessen mit `ResizeObserver`; `0` vor der ersten
 * Messung. Auch später eingehängte Elemente zählen (wie bei `useVeitContainerStage`).
 */
export function useVeitInnerWidth(ref: RefObject<HTMLElement | null> | null): number {
  const [width, setWidth] = useState(0);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const observed = useRef<HTMLElement | null>(null);

  useVeitIsomorphicLayoutEffect(() => {
    const el = ref?.current ?? null;
    if (el !== observed.current) {
      observed.current = el;
      setTarget(el);
    }
  });

  useVeitIsomorphicLayoutEffect(() => {
    if (target == null || typeof ResizeObserver === 'undefined') return;
    const update = () => setWidth(Math.round(readInnerWidth(target)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(target);
    return () => ro.disconnect();
  }, [target]);

  return ref == null ? 0 : width;
}
