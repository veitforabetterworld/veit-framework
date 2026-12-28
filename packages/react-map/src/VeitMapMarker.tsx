import { VeitPressable } from '@veit/ui';
import { Marker } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useVeitWebMap } from './MapSurface.js';
import type { VeitMapMarkerProps } from './marker.types.js';

/** Eine Ansicht an einer Stelle der Karte. Für viele Punkte sind Formen in `content` schneller. */
export function VeitMapMarker({ position: [lng, lat], label, anchor = 'center', onPress, onMove, onDrag, children }: VeitMapMarkerProps) {
  const map = useVeitWebMap()!;
  const [box] = useState(() => document.createElement('div'));
  const marker = useRef<Marker>(null);
  const latest = useRef({ onMove, onDrag });
  latest.current = { onMove, onDrag };

  useEffect(() => {
    const created = new Marker({ element: box, anchor }).setLngLat([lng, lat]).addTo(map);
    marker.current = created;
    created.on('drag', () => latest.current.onDrag?.(created.getLngLat().toArray()));
    created.on('dragend', () => latest.current.onMove?.(created.getLngLat().toArray()));
    // Der Klick auf den Marker ist keiner auf die Karte darunter.
    const stop = (event: Event) => event.stopPropagation();
    box.addEventListener('click', stop);
    return () => {
      box.removeEventListener('click', stop);
      created.remove();
    };
  }, [map, box, anchor]);
  useEffect(() => void marker.current?.setLngLat([lng, lat]), [lng, lat]);
  useEffect(() => {
    marker.current?.setDraggable(onMove !== undefined);
    box.style.cursor = onMove ? 'grab' : '';
    box.style.pointerEvents = onMove || onPress ? '' : 'none';
  }, [box, onMove !== undefined, onPress !== undefined]);

  return createPortal(onPress ? <VeitPressable label={label} onPress={onPress}>{children}</VeitPressable> : children, box);
}
