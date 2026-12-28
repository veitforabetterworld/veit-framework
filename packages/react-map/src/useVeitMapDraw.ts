import type { VeitMapContent, VeitMapLngLat, VeitMapPress } from '@veit/map';
import { maxEdgeMetersForMapZoom } from '@veit/map/geo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { VeitMapController } from './controller.js';
import { drawContent } from './drawContent.js';
import { veitDrawAddVertex, veitDrawCanFinish, veitDrawFinish, veitDrawKeyAction, veitDrawSnap, type VeitDrawGeometry, type VeitDrawMode, type VeitDrawVertex, type VeitSnapId, type VeitSnapPoint } from './drawLogic.js';
import { useVeitMapView } from './useMapController.js';

export type VeitMapDrawOptions = {
  map: VeitMapController;
  /** Was gezeichnet wird; `null` = nichts. Ein Wechsel verwirft Angefangenes. */
  mode: VeitDrawMode | null;
  /** Fertige Form. Die App beendet den Modus selbst. */
  onComplete: (geometry: VeitDrawGeometry) => void;
  /** Escape oder „Abbrechen“. */
  onCancel: () => void;
  /** Punkte, an denen Stützpunkte fangen. */
  snapPoints?: readonly VeitSnapPoint[];
  color: string;
};

export type VeitMapDraw = {
  active: boolean;
  vertices: readonly VeitDrawVertex[];
  /** Vorschau, ganz oben in `content`. */
  content: VeitMapContent;
  /** An `onPress` und `onHover` der Karte geben, solange `active`. */
  press: (press: VeitMapPress) => void;
  hover: (at: VeitMapLngLat | null) => void;
  /** Stützpunkt von außen, z. B. der eigene Standort oder ein vorhandener Punkt. */
  add: (position: VeitMapLngLat, snapId?: VeitSnapId | null) => void;
  canFinish: boolean;
  /** Kreis und Rechteck gehen schon nach einem Tipp fertig, dann in Standardgröße. */
  finish: () => void;
  undo: () => void;
  cancel: () => void;
};

const typing = (target: EventTarget | null) => target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]') !== null;

/** Zeichnen mit Tippen: Stützpunkte setzen, fangen, zurücknehmen, abschließen. Speichern ist Sache der App. */
export function useVeitMapDraw(options: VeitMapDrawOptions): VeitMapDraw {
  const { map, mode, color } = options;
  const [vertices, setVertices] = useState<readonly VeitDrawVertex[]>([]);
  const [cursor, setCursor] = useState<VeitMapLngLat | null>(null);
  const zoom = useVeitMapView(map)?.zoom ?? 10;
  const now = useRef({ options, vertices });
  now.current = { options, vertices };

  const keep = useCallback((next: readonly VeitDrawVertex[]) => {
    now.current.vertices = next;
    setVertices(next);
  }, []);
  const place = useCallback((vertex: VeitDrawVertex) => {
    const { mode: current, onComplete } = now.current.options;
    if (!current) return;
    const step = veitDrawAddVertex(current, now.current.vertices, vertex);
    keep(step.vertices);
    if (step.complete) onComplete(step.complete);
  }, [keep]);
  const actions = useMemo(
    () => ({
      press: ({ lngLat }: VeitMapPress) => place(veitDrawSnap(lngLat, now.current.options.snapPoints)),
      hover: (at: VeitMapLngLat | null) => setCursor(at && veitDrawSnap(at, now.current.options.snapPoints).position),
      add: (position: VeitMapLngLat, snapId: VeitSnapId | null = null) => place({ position, snapId }),
      finish: () => {
        const { mode: current, onComplete } = now.current.options;
        const geometry = current && veitDrawFinish(current, now.current.vertices);
        if (!geometry) return;
        keep([]);
        onComplete(geometry);
      },
      undo: () => keep(now.current.vertices.slice(0, -1)),
      cancel: () => {
        keep([]);
        now.current.options.onCancel();
      },
    }),
    [keep, place],
  );

  useEffect(() => {
    keep([]);
    setCursor(null);
    if (!mode || Platform.OS !== 'web') return;
    const onKey = (event: KeyboardEvent) => {
      const action = event.defaultPrevented || typing(event.target) ? null : veitDrawKeyAction(event.key);
      if (!action) return;
      event.preventDefault();
      actions[action]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, actions, keep]);

  const content = useMemo(() => drawContent(mode, vertices, cursor, color, maxEdgeMetersForMapZoom(zoom)), [mode, vertices, cursor, color, zoom]);
  return { active: mode !== null, vertices, content, canFinish: mode !== null && veitDrawCanFinish(mode, vertices), ...actions };
}
