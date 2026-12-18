/**
 * `@veit/map/import`: Gegenstück zu `@veit/map/export` – GeoJSON, GPX, KML und KMZ in das neutrale Modell lesen.
 * Host-eigene Metadaten stehen je Merkmal in `raw`; Fehler sind `VeitImportError` mit festem `code`.
 */
export { normalizeHexColor } from './common.js';
export { detectImportFormat, kmzToKml, parseImport, readImportFile, sniffImportFormat, VEIT_IMPORT_ACCEPT } from './file.js';
export { parseGeoJson } from './geojson.js';
export { parseGpx } from './gpx.js';
export { kmlColorToHex, parseKml } from './kml.js';
export {
  VeitImportError,
  type VeitImportDocument,
  type VeitImportErrorCode,
  type VeitImportFeature,
  type VeitImportFormat,
  type VeitXmlImportOptions,
} from './types.js';
