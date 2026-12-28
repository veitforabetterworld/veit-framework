/** `@veit/brouter`: Routing ohne Internet (BRouter), eine Engine für Browser, Node und Android. */
export {
  createOfflineRouter,
  ROUTE_PROFILES,
  ROUTER_MEMORY_MB,
  segmentsOf,
  type OfflineRouter,
  type OpenRouterFile,
  type RouteJob,
  type RouteMode,
  type RoutePoint,
  type RouterFile,
  type RouterRuntime,
} from './router.js';
export { errorParts, parseRoute, RouteError, type OfflineRoute, type RouteErrorCode, type RouteErrorParts, type RouteTurn, type RouteTurnKind, type RouteWay } from './result.js';
export { segmentName, segmentsForBounds, type SegmentBounds } from './segments.js';
