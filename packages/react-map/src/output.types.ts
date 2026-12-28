import type { VeitMapView } from '@veit/map';
import type { VeitPrintPage } from '@veit/map/print';
import type { StyleSpecification } from 'maplibre-gl';

export type MapOutput = {
  /** Kartenbild als Data-URI. */
  image: (style: StyleSpecification, bounds: VeitMapView['bounds'], size: { width: number; height: number }) => Promise<string>;
  /** Browser: Druckdialog, der auch als PDF speichert. App: PDF zum Teilen, Speichern oder Drucken. */
  print: (html: string, page: VeitPrintPage, fileName: string) => Promise<void>;
  /** Browser: lädt herunter. App: zum Teilen oder Speichern. */
  save: (text: string, fileName: string, mime: string) => Promise<void>;
  /** Eine Datei wählen; `null`: abgebrochen. `accept`: Endungen, das System der App zeigt alle Dateien. */
  pick: (accept: string) => Promise<(Blob & { name: string }) | null>;
};
