import { Map as MapLibreMap, type StyleSpecification } from 'maplibre-gl';
import type { VeitMapView } from '../view.js';

const TIMEOUT_MS = 30_000;

/** Zeichnet einen Ausschnitt ohne Bildschirm und liefert ihn als Data-URI; was nach 30 Sekunden fehlt, bleibt leer. */
export async function webMapImage(style: StyleSpecification, bounds: VeitMapView['bounds'], { width, height }: { width: number; height: number }): Promise<string> {
  const box = document.createElement('div');
  Object.assign(box.style, { position: 'fixed', left: '-10000px', top: '0', width: `${width}px`, height: `${height}px` });
  document.body.append(box);
  const map = new MapLibreMap({ container: box, style, bounds, fitBoundsOptions: { padding: 0 }, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: 2, canvasContextAttributes: { preserveDrawingBuffer: true } });
  try {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, TIMEOUT_MS);
      map.once('idle', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    return map.getCanvas().toDataURL('image/jpeg', 0.92);
  } finally {
    map.remove();
    box.remove();
  }
}
