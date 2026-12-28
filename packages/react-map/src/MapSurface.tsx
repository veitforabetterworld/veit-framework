import { createWebMap, type WebMap, type WebMapScene } from '@veit/map/web';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { createContext, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { MapSurfaceProps } from './mapSurface.types.js';
import './webMapSetup.js';

const WebMapContext = createContext<MapLibreMap | null>(null);

/** Die MapLibre-Karte im Browser, für Kinder von `VeitMap`, die mehr brauchen als Inhalte (3D-Welt). In der App `null`. */
export const useVeitWebMap = (): MapLibreMap | null => useContext(WebMapContext);

export function MapSurface(props: MapSurfaceProps) {
  const { style, content, globe, terrain, inset, label, children } = props;
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const web = useRef<WebMap>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);

  // Vor `useImperativeHandle`: Das Steuergerät holt beim Anmelden wartende Ausschnitte nach, da muss es die Karte schon geben.
  useLayoutEffect(() => {
    const { camera, ...first } = latest.current;
    const scene: WebMapScene = { style: first.style, content: first.content, globe: first.globe, terrain: first.terrain };
    const created = createWebMap(box.current!, scene, camera, first.inset, () => ({ onReady: setMap, onView: latest.current.onView, onPress: latest.current.onPress, onLongPress: latest.current.onLongPress, onHover: latest.current.onHover }));
    web.current = created;
    return () => {
      web.current = null;
      created.destroy();
      setMap(null);
    };
  }, []);
  useEffect(() => web.current?.show({ style, content, globe, terrain }), [style, content, globe, terrain]);
  useEffect(() => web.current?.setInset(inset), [inset]);
  useImperativeHandle(props.ref, () => ({ move: (to) => web.current?.move(to), frame: (bounds, options) => web.current?.frame(bounds, options) }), []);

  return (
    <>
      <div ref={box} role="region" aria-label={label} style={{ position: 'absolute', inset: 0 }} />
      {map ? <WebMapContext.Provider value={map}>{children}</WebMapContext.Provider> : null}
    </>
  );
}
