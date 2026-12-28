import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// `?worker&url`: Vite baut den Worker selbst und legt ihn als `.js` ab. Mit `?url` bliebe es `.mjs`, das Debians nginx
// als application/octet-stream ausliefert; der Browser verweigert dann den Modul-Worker (Vektorkarten bleiben leer).
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

setWorkerUrl(maplibreWorkerUrl);
