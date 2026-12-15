import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/**
 * MapLibre sucht seinen Worker neben dem eigenen Modul. Gebündelt liegt das unter /assets/, wo Vite keinen Worker
 * ablegt: Ohne diese Zeile zeichnen Vektorkarten (Standard, Amtlich, Flurkarte) im Produktions-Build nichts, nur
 * Rasterbilder erscheinen. Darum setzt die Karte Worker und CSS selbst, nicht jede App.
 */
setWorkerUrl(maplibreWorkerUrl);
