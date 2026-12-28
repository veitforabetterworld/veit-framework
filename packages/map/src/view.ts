import type { VeitMapHit } from './hits.js';

export type VeitMapLngLat = [lng: number, lat: number];
export type VeitMapCamera = { center: VeitMapLngLat; zoom: number; bearing: number; pitch: number };
/** Kamera samt sichtbarem Ausschnitt `[west, south, east, north]`. */
export type VeitMapView = VeitMapCamera & { bounds: [west: number, south: number, east: number, north: number] };
export type VeitMapPress = { lngLat: VeitMapLngLat; hits: VeitMapHit[] };
/** Verdeckter Rand der Karte in px (Fenster, Leisten). */
export type VeitMapInset = { top: number; right: number; bottom: number; left: number };
/** Ziel der Kamera; Fehlendes bleibt. `animate: false` springt. */
export type VeitMapMove = Partial<VeitMapCamera> & { animate?: boolean };
export type VeitMapFrame = { maxZoom?: number; bearing?: number; pitch?: number; animate?: boolean };
