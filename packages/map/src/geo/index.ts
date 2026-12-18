/**
 * `@veit/map/geo`: Geometrie ohne MapLibre und three.js – Distanzen, Peilung, Großkreise, geodätische Kreise und
 * Rechtecke, Längen und Flächen, Fangen an Punkten, Ringe und Web-Mercator-Kacheln. Tupel sind `[lng, lat]`.
 */
export {
  EARTH_MEAN_RADIUS_M,
  WGS84_RADIUS_M,
  isFiniteLngLat,
  swapLngLat,
  toLatLngObject,
  toLngLat,
  type GeoBounds,
  type LatLngObject,
  type LngLat,
  type LngLatInput,
} from './coords.js';
export {
  VERTEX_SNAP_RADIUS_M,
  bearing,
  boundsFromCoordinates,
  boundsToBbox,
  geodesicDestination,
  haversineDistance,
  nearestWithin,
  normalizeLng,
  snapToNearestPoint,
} from './distance.js';
export {
  circleToPolygon,
  closeRing,
  densifyLineGeodesic,
  densifyRingGeodesic,
  geodesicCircleToRing,
  geodesicRectangleToRing,
  maxEdgeMetersForMapZoom,
  unwrapClosedRing,
  unwrapLongitudes,
  type GeodesicCircleOptions,
} from './geodesic.js';
export {
  geodesicDiskAreaM2,
  geodesicSphereOutsideDiskAreaM2,
  greatCircleDistanceSphereM,
  polygonAreaPlanarM2,
  polygonAreaSphericalM2,
  polylineBandAreaApproxM2,
  polylineLengthMeters,
  polylineLengthMetersSphere,
  sphereSurfaceM2,
  sphericalPolygonSignedSteradians,
} from './measures.js';
export * from './tiles.js';
/** Ring-Helfer aus `@veit/map/world3d` (Näherung in der Ebene, `[lng, lat]`). */
export { pointInRing, ringAreaM2, ringBbox } from '../world3d/ringMath.js';
