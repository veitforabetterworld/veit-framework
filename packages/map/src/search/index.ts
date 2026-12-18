/**
 * `@veit/map/search`: Ortssuche mit austauschbaren Anbietern (Photon, Nominatim, eigener Host-Dienst), POIs über
 * Overpass und Navigation der Karte zum Treffer. Ohne UI; die Komponente baut `@veit/react-map`.
 */
export { createOsmPlaceSearch, createPlaceSearch, scoreTextMatch, type VeitPlaceSearch, type VeitPlaceSearchOptions } from './client.js';
export {
  navigateMapToSearchTarget,
  SEARCH_FIT_PADDING_PX,
  SEARCH_POINT_ZOOM,
  searchTargetForCoordinates,
  searchTargetForResult,
  type SearchNavigableMap,
  type VeitSearchTarget,
} from './navigation.js';
export {
  formatNominatimLabel,
  formatNominatimSubtitle,
  NOMINATIM_URL,
  nominatimProvider,
  parseNominatimRows,
  type NominatimProviderOptions,
  type NominatimRow,
} from './nominatim.js';
export {
  formatPhotonLabel,
  formatPhotonSubtitle,
  parsePhotonFeatures,
  PHOTON_URL,
  photonProvider,
  type PhotonFeature,
  type PhotonFeatureProperties,
  type PhotonProviderOptions,
} from './photon.js';
export {
  buildOverpassPoiQuery,
  OVERPASS_URL,
  parseOverpassPois,
  searchPoisAround,
  VEIT_POI_CATEGORIES,
  veitPoiCategoryTexts,
  type VeitPoiCategory,
} from './poi.js';
export {
  VeitSearchError,
  type FetchLike,
  type VeitPlaceResult,
  type VeitPlaceSearchContext,
  type VeitPlaceSearchProvider,
  type VeitSearchErrorCode,
} from './types.js';
export { boundsFromCoordinates } from '../geo/distance.js';
export type { GeoBounds } from '../geo/coords.js';
