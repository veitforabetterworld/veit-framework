import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// `?worker&url`: Vite baut den Worker selbst und legt ihn als `.js` ab. Mit `?url` bliebe es `.mjs`, das Debians nginx
// als application/octet-stream ausliefert; der Browser verweigert dann den Modul-Worker (Vektorkarten bleiben leer).
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

/**
 * MapLibre sucht seinen Worker neben dem eigenen Modul. Gebündelt liegt das unter /assets/, wo Vite keinen Worker
 * ablegt: Ohne diese Zeile zeichnen Vektorkarten (Standard, Amtlich, Flurkarte) im Produktions-Build nichts, nur
 * Rasterbilder erscheinen. Darum setzt die Karte Worker und CSS selbst, nicht jede App, und keine App braucht dafür
 * eine eigene nginx-Regel für `.mjs`.
 */
setWorkerUrl(maplibreWorkerUrl);
