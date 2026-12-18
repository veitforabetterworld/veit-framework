import { toLngLat, type LngLat, type LngLatInput } from '@veit/map/geo';
import type { MapMouseEvent } from 'maplibre-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useMap } from './MapContext.js';
import {
  veitDrawAddVertex,
  veitDrawCanFinish,
  veitDrawFinish,
  veitDrawKeyAction,
  veitDrawPreview,
  veitDrawSnap,
  type VeitDrawGeometry,
  type VeitDrawMode,
  type VeitDrawPreviewShapes,
  type VeitDrawVertex,
  type VeitSnapId,
  type VeitSnapPoint,
} from './veitMapDrawLogic.js';

export type UseVeitMapDrawOptions = {
  /** Aktiver Modus; `null` = nicht zeichnen. Ein Wechsel verwirft angefangene Stützpunkte. */
  mode: VeitDrawMode | null;
  /** Fertige Geometrie. Der Modus bleibt aktiv (der Host setzt `mode` auf `null`, wenn er fertig ist). */
  onComplete: (geometry: VeitDrawGeometry) => void;
  /** Escape oder Enter ohne Stützpunkte: der Host beendet den Modus. */
  onCancel?: () => void;
  /** Punkte des Hosts, an denen Stützpunkte fangen (z. B. Punktelemente). */
  snapPoints?: readonly VeitSnapPoint[];
  /** Tastatur (Escape, Enter, Rücktaste) auf dem Fenster. Standard `true`. */
  keyboard?: boolean;
};

export type VeitMapDrawState = {
  mode: VeitDrawMode | null;
  vertices: readonly VeitDrawVertex[];
  /** Cursor (gefangen), solange die Maus über der Karte ist. */
  cursor: LngLat | null;
  preview: VeitDrawPreviewShapes;
  canFinish: boolean;
  /** Abschließen; liefert die Geometrie (auch an `onComplete`) oder `null`. */
  finish: () => VeitDrawGeometry | null;
  /** Angefangene Stützpunkte verwerfen und `onCancel` rufen. */
  cancel: () => void;
  undo: () => void;
  /** Stützpunkt von außen setzen (z. B. Klick auf ein vorhandenes Punktelement mit dessen ID). */
  addVertex: (position: LngLatInput, snapId?: VeitSnapId | null) => void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') != null;
}

/**
 * Zeichnen auf der Karte ohne Elementmodell: Klicks setzen Stützpunkte (mit Fangen), die Maus zieht eine
 * Live-Vorschau, Enter schließt ab, Escape bricht ab, Rücktaste nimmt zurück. Das Ergebnis ist eine Geometrie in
 * `[lng, lat]`; Formular, Ebene und Speichern bleiben im Host. Nur unter `<VeitMap>`. Vorschau: `<VeitDrawPreview>`.
 */
export function useVeitMapDraw(options: UseVeitMapDrawOptions): VeitMapDrawState {
  const { mode, keyboard = true } = options;
  const map = useMap();
  const [vertices, setVertices] = useState<VeitDrawVertex[]>([]);
  const [cursor, setCursor] = useState<LngLat | null>(null);
  const latest = useRef({ options, vertices });
  latest.current = { options, vertices };

  useEffect(() => {
    setVertices([]);
    setCursor(null);
  }, [mode]);

  const apply = useCallback((vertex: VeitDrawVertex) => {
    const { options: o, vertices: current } = latest.current;
    if (o.mode == null) return;
    const step = veitDrawAddVertex(o.mode, current, vertex);
    latest.current.vertices = step.vertices;
    setVertices(step.vertices);
    if (step.complete) o.onComplete(step.complete);
  }, []);

  const addVertex = useCallback(
    (position: LngLatInput, snapId: VeitSnapId | null = null) => {
      apply({ position: toLngLat(position), snapId });
    },
    [apply],
  );

  const finish = useCallback(() => {
    const { options: o, vertices: current } = latest.current;
    if (o.mode == null) return null;
    const geometry = veitDrawFinish(o.mode, current);
    if (geometry) {
      latest.current.vertices = [];
      setVertices([]);
      o.onComplete(geometry);
    } else if (current.length === 0) {
      o.onCancel?.();
    }
    return geometry;
  }, []);

  const cancel = useCallback(() => {
    latest.current.vertices = [];
    setVertices([]);
    latest.current.options.onCancel?.();
  }, []);

  const undo = useCallback(() => {
    setVertices((prev) => {
      const next = prev.slice(0, -1);
      latest.current.vertices = next;
      return next;
    });
  }, []);

  // Klicks und Mausbewegung auf der Karte; Fadenkreuz, solange gezeichnet wird.
  useEffect(() => {
    if (mode == null) return;
    const canvas = map.getCanvas();
    const previousCursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';
    let raf = 0;
    let pending: LngLat | null = null;
    const onClick = (event: MapMouseEvent) => {
      apply(veitDrawSnap([event.lngLat.lng, event.lngLat.lat], latest.current.options.snapPoints));
    };
    const onMove = (event: MapMouseEvent) => {
      pending = [event.lngLat.lng, event.lngLat.lat];
      if (raf !== 0) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (pending) setCursor(veitDrawSnap(pending, latest.current.options.snapPoints).position);
      });
    };
    const onOut = () => {
      pending = null;
      setCursor(null);
    };
    map.on('click', onClick);
    map.on('mousemove', onMove);
    map.on('mouseout', onOut);
    return () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      map.off('click', onClick);
      map.off('mousemove', onMove);
      map.off('mouseout', onOut);
      canvas.style.cursor = previousCursor === 'crosshair' ? '' : previousCursor;
    };
  }, [map, mode, apply]);

  useEffect(() => {
    if (mode == null || !keyboard) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      const action = veitDrawKeyAction(event.key);
      if (action == null) return;
      if (action === 'undo' && latest.current.vertices.length === 0) return;
      event.preventDefault();
      if (action === 'cancel') cancel();
      else if (action === 'finish') finish();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, keyboard, cancel, finish, undo]);

  const preview = useMemo(() => veitDrawPreview(mode, vertices, cursor), [mode, vertices, cursor]);
  const canFinish = mode != null && veitDrawCanFinish(mode, vertices);

  return { mode, vertices, cursor, preview, canFinish, finish, cancel, undo, addVertex };
}
