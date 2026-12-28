import type { StyleSpecification } from 'maplibre-gl';
import type { VeitMapTiles } from '../content.js';
import type { MapTheme } from '../types.js';

/** Ein Kartenhintergrund als reine Daten; Vektorkarten zuerst (scharf bei Neigung und auf dem Globus). */
export type BasemapDefinition = {
  id: string;
  label: string;
  /** Adresse oder Inhalt des Stils. */
  style: (theme: MapTheme) => string | StyleSpecification;
  /** Ändert den geladenen Stil (Farben, Schriftgrößen); bekommt eine eigene Kopie. */
  adapt?: (style: StyleSpecification, theme: MapTheme) => StyleSpecification;
  /** Kacheln, die vom Ausschnitt abhängen (Flurkarte des Bundeslands). Gleiche Kacheln behalten ihre `id`. */
  tilesAt?: (view: { center: [lng: number, lat: number]; zoom: number }) => VeitMapTiles[];
  /** Quellenangabe auf der Karte. */
  attribution: string;
  /** Quellenangabe im Druck; sonst `attribution`. */
  attributionLong?: string;
  /** Ein Satz für die Auswahl. */
  description?: string;
  /** Vorschaubild. */
  preview?: string;
  /** Vorschaubild für einen Ort, z. B. die Flurkarte des Bundeslands. */
  previewAt?: (lngLat: [lng: number, lat: number]) => string | undefined;
};
