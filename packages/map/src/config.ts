export type MapBbox = [west: number, south: number, east: number, north: number];

export type MapConfig = {
  /** Adresse der App im Netz. Die App nennt sie Kartendiensten bei Vorschaubildern; manche weisen Anfragen ohne Herkunft ab. */
  appUrl: string | null;
  terrain: {
    /** Terrarium raster-DEM tiles, `{z}/{x}/{y}` template. */
    tilesUrl: string;
    exaggeration: number;
  };
  /** Vector tiles (OpenMapTiles schema) for the buildings; the default is the OpenFreeMap planet. */
  planet: { url: string } | { tiles: string[] };
  world3d: {
    /** Animated cars and trains. They force a redraw per frame. */
    traffic: boolean;
    /**
     * URL of a backend that aggregates OSM barriers (fences, hedges, single trees, power lines)
     * for a bbox. Without it the 3D world skips that detail level.
     */
    detailUrl: ((bbox: MapBbox) => string) | null;
  };
};

let current: MapConfig = {
  appUrl: null,
  terrain: { tilesUrl: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', exaggeration: 1 },
  planet: { url: 'https://tiles.openfreemap.org/planet' },
  world3d: { traffic: true, detailUrl: null },
};

export type MapConfigPatch = { [Key in keyof MapConfig]?: Key extends 'planet' | 'appUrl' ? MapConfig[Key] : Partial<MapConfig[Key]> };

/** Einstellungen aller Karten der App, einmal beim Start. */
export function configureMap(patch: MapConfigPatch): void {
  current = {
    appUrl: patch.appUrl ?? current.appUrl,
    terrain: { ...current.terrain, ...patch.terrain },
    planet: patch.planet ?? current.planet,
    world3d: { ...current.world3d, ...patch.world3d },
  };
}

export const getMapConfig = (): MapConfig => current;
