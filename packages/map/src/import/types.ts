import type { VeitExportDocument, VeitExportFeature } from '../export/types.js';

/**
 * Neutrales Importmodell: dasselbe wie `VeitExportDocument` aus `@veit/map/export` plus Rohdaten je Merkmal, damit
 * Export → Import → Export ohne Umbau geht und der Host eigene Metadaten (z. B. `plenivo_*`) selbst auslesen kann.
 */

export type VeitImportFormat = 'kml' | 'kmz' | 'gpx' | 'geojson';

/** Merkmal wie im Exportmodell; `raw` hält alle Eigenschaften der Quelle ungefiltert. */
export type VeitImportFeature = VeitExportFeature & {
  /**
   * Erweiterungspunkt für den Host: GeoJSON-`properties` (Originalwerte), KML `ExtendedData`/`SchemaData`
   * (Texte), GPX `<extensions>` (Blätter als `localName → Text`). Bekannte Felder (Name, Farbe …) stehen zusätzlich
   * schon in `name`, `color` usw.; `properties` enthält die übrigen einfachen Werte (wie beim Export).
   */
  raw: Record<string, unknown>;
};

export type VeitImportDocument = Omit<VeitExportDocument, 'features'> & {
  /** Name aus der Datei, sonst leer (der Host setzt dann z. B. den Dateinamen). */
  name: string;
  format: VeitImportFormat;
  /** Ordner bzw. Ebenen in Reihenfolge des Auftretens (KML-Folder, GPX `type`, GeoJSON `folder`/`layer`). */
  folders: string[];
  features: VeitImportFeature[];
};

export type VeitImportErrorCode =
  | 'unsupported_format'
  | 'geojson_invalid'
  | 'gpx_invalid'
  | 'kml_invalid'
  | 'kmz_no_kml'
  | 'xml_parser_missing';

/** Fehler beim Import; `code` (und `message`) ist ein fester Code, die Übersetzung macht der Host. */
export class VeitImportError extends Error {
  readonly code: VeitImportErrorCode;
  constructor(code: VeitImportErrorCode, options?: { cause?: unknown }) {
    super(code, options);
    this.name = 'VeitImportError';
    this.code = code;
  }
}

/** Optionen der XML-Leser: eigener DOMParser (z. B. aus `@xmldom/xmldom` in Node), sonst `globalThis.DOMParser`. */
export type VeitXmlImportOptions = {
  domParser?: { new (): { parseFromString(text: string, type: string): unknown } };
};
