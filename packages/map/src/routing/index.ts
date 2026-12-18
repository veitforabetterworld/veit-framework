/**
 * `@veit/map/routing`: OSRM-Client mit Zeitlimit, Reihenfolge von Wegpunkten (TSP) und Rundtour aus Teilstrecken.
 * Fachliche Routen (z. B. Verkehrszeichen-Ketten) bleiben im Host.
 */
export {
  createOsrmClient,
  fetchWithTimeout,
  OSRM_PUBLIC_URL,
  OSRM_TIMEOUT_MS,
  type OsrmClient,
  type OsrmClientOptions,
  type VeitRoute,
} from './osrm.js';
export {
  ensureConnectedNeighbors,
  getKNearestNeighbors,
  orderByIndices,
  orderByNearestNeighbor,
  solveTsp,
  solveTspOnSparseGraph,
} from './order.js';
export { planRoundTrip, type VeitRoundTrip } from './roundTrip.js';
export { bearing, haversineDistance } from '../geo/distance.js';
