/** `@veit/brouter`: Routing ohne Internet (BRouter), eine Engine für Browser, Node und Android. */
export {
  createOfflineRouter,
  ROUTE_PROFILES,
  type OfflineRouter,
  type OpenRouterFile,
  type RouteMode,
  type RouterFile,
  type RouterRuntime,
} from './router.js';
export { parseRoute, RouteError, type OfflineRoute, type RouteErrorCode, type RouteTurn, type RouteTurnKind, type RouteWay } from './result.js';
export { segmentName, segmentsForBounds, type SegmentBounds } from './segments.js';
