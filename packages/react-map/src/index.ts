export { BasemapSwitcher, type BasemapSwitcherProps } from './BasemapSwitcher.js';
export { VeitMapContext, useMap, useVeitMap, useVeitMapOptional, type VeitMapContextValue } from './MapContext.js';
export {
  VeitMap,
  type VeitMapFrameOptions,
  type VeitMapFrameTarget,
  type VeitMapHandle,
  type VeitMapProps,
  type VeitMapView,
  type VeitMapWorld3d,
} from './VeitMap.js';
export {
  VEIT_MAP_FRAME_MARGIN_PX,
  veitMapFrameBounds,
  veitMapFrameFits,
  veitMapFramePadding,
  veitMapFrameSamples,
  veitMapFrameZoom,
  type VeitMapBounds,
  type VeitMapPadding,
} from './veitMapFrame.js';
export { useMapEvent } from './useMapEvent.js';
export { useMapLayer } from './useMapLayer.js';
export {
  VeitCircle,
  VeitMarker,
  VeitPolygon,
  VeitPolyline,
  VeitPopup,
  useVeitMapPointer,
  veitLngLat,
  veitLngLatFromEvent,
  veitLngLatPair,
  type VeitLngLat,
  type VeitLngLatInput,
  type VeitMapPointerEvent,
  type VeitMarkerProps,
  type VeitPaint,
  type VeitPathProps,
  type VeitPopupProps,
} from './VeitShapes.js';
export { VeitExportButtons, type VeitExportButtonsProps } from './VeitExportButtons.js';
export { VeitMapControls, type VeitMapControlsProps } from './VeitMapControls.js';
export { veitLocalizedBasemaps } from './veitBasemapTexts.js';
export { veitMapPadding, veitMapTexts, veitMapTextsFor, type VeitMapTexts } from './veitMapTexts.js';
export { useBasemapPreference } from './useBasemapPreference.js';

// Suche (Orte über @veit/map/search, eigene Objekte des Hosts)
export {
  VeitMapSearch,
  VeitMapSearchPreview,
  type VeitMapSearchPreviewItem,
  type VeitMapSearchPreviewProps,
  type VeitMapSearchProps,
} from './VeitMapSearch.js';
export {
  useVeitMapSearch,
  useVeitSearchNavigate,
  type UseVeitMapSearchOptions,
  type VeitMapSearchState,
} from './useVeitMapSearch.js';
export {
  VEIT_MAP_SEARCH_DEBOUNCE_MS,
  VEIT_MAP_SEARCH_LOCAL_LIMIT,
  VEIT_MAP_SEARCH_MIN_QUERY,
  VEIT_OSM_SEARCH_SOURCES,
  veitLocalSearch,
  veitMapSearchTexts,
  veitMapSearchTextsFor,
  veitMergeSearchHits,
  veitPlaceSearchHit,
  veitSearchActiveIndex,
  veitSearchDisplayOrder,
  veitSearchEnterHit,
  veitSearchNeedsOsmAttribution,
  veitSearchSections,
  type VeitLocalSearchOptions,
  type VeitMapSearchGroup,
  type VeitMapSearchHit,
  type VeitMapSearchSection,
  type VeitMapSearchTexts,
} from './veitMapSearchLogic.js';

// Standort
export { useVeitGeolocation, type UseVeitGeolocationOptions, type VeitGeolocationState } from './useVeitGeolocation.js';
export { VeitLocationMarker, type VeitLocationMarkerProps } from './VeitLocationMarker.js';
export {
  VEIT_ACCURACY_MAX_RADIUS_M,
  VEIT_GEO_ATTEMPTS,
  VEIT_GEO_LOW_ACCURACY_WATCH_OPTIONS,
  VEIT_GEO_WATCH_ATTEMPTS,
  VEIT_GEO_WATCH_OPTIONS,
  VEIT_HEADING_THROTTLE_MS,
  VEIT_LOCATE_MIN_ZOOM,
  VEIT_LOCATION_COLOR,
  isVeitGeoPermissionDenied,
  requestVeitGeolocation,
  veitAccuracyRadius,
  veitGeoPositionFrom,
  veitGeolocationTexts,
  veitGeolocationTextsFor,
  veitHeadingFromOrientation,
  type VeitGeoPosition,
  type VeitGeolocationMode,
  type VeitGeolocationTexts,
} from './veitGeolocationLogic.js';

// Zeichnen und Bearbeiten
export { useVeitMapDraw, type UseVeitMapDrawOptions, type VeitMapDrawState } from './useVeitMapDraw.js';
export { VeitDrawPreview, type VeitDrawPreviewProps } from './VeitDrawPreview.js';
export { VeitVertexHandles, type VeitVertexHandlesProps } from './VeitVertexHandles.js';
export { VeitGeodesicPolygon, VeitGeodesicPolyline, type VeitGeodesicShapeProps } from './VeitGeodesicShapes.js';
export { VeitMaskPolygon, type VeitMaskPolygonProps } from './VeitMaskPolygon.js';
export { VeitPixelDot, type VeitPixelDotProps } from './VeitPixelDot.js';
export { useVeitMapInteractionTick } from './useVeitMapInteractionTick.js';
export {
  VEIT_DRAW_COLOR,
  VEIT_DRAW_DEFAULT_CIRCLE_RADIUS_M,
  VEIT_DRAW_DEFAULT_RECTANGLE_M,
  VEIT_DRAW_FILL,
  VEIT_DRAW_MIN_SIZE_M,
  VEIT_DRAW_MIN_VERTICES,
  VEIT_WORLD_RING,
  veitCircleFromPoints,
  veitDrawAddVertex,
  veitDrawCanFinish,
  veitDrawFinish,
  veitDrawGeometryPoints,
  veitDrawGeometryRing,
  veitDrawKeyAction,
  veitDrawPreview,
  veitDrawSnap,
  veitMoveVertex,
  veitRectangleFromCorners,
  type VeitDrawGeometry,
  type VeitDrawMode,
  type VeitDrawPreviewShapes,
  type VeitDrawStep,
  type VeitDrawVertex,
  type VeitSnapId,
  type VeitSnapPoint,
} from './veitMapDrawLogic.js';

// Druck (PDF über @veit/map/print)
export {
  VeitMapPrintForm,
  VeitMapPrintRegion,
  useVeitMapPrint,
  type UseVeitMapPrintOptions,
  type VeitMapPrintFormProps,
  type VeitMapPrintRegionProps,
  type VeitMapPrintState,
} from './VeitMapPrint.js';
export {
  VEIT_MAP_PRINT_DEFAULTS,
  VEIT_MAP_PRINT_FIELD_MAX,
  VEIT_MAP_PRINT_PAPERS,
  veitBboxRing,
  veitMapPrintAspect,
  veitMapPrintFormTexts,
  veitMapPrintFormTextsFor,
  veitMapPrintHasOrientation,
  veitMapPrintInitial,
  veitMapPrintTitle,
  type VeitMapPrintFormTexts,
  type VeitMapPrintSettings,
} from './veitMapPrintFormLogic.js';
