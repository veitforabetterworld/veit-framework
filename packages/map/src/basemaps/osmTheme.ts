import type { StyleSpecification } from "maplibre-gl";
import type { MapTheme } from "../types.js";

const LABEL = "#e8eaef";
const LABEL_HALO = "rgba(8,10,14,0.92)";
const ROAD = "#8b95a3";
const ROAD_STRONG = "#d5dbe3";
const CASING = "#9aa3b0";
const BOUNDARY = "#b7c0cc";
const WATER = "#3494d4";
const WATER_LINE = "#8fd4ff";
const WATER_LABEL = "#d7ebf8";
const LIGHT_WATER = "#3d86c0";
const LIGHT_WATER_LINE = "#1d5f96";
const LIGHT_WATER_LABEL = "#12365c";

/** Gleiche Stufung wie OpenFreeMap Positron: Stadt deutlich größer als Ort. */
const PLACE_TEXT_SIZE: Record<string, unknown[]> = {
  place_other: ["interpolate", ["linear"], ["zoom"], 8, 9, 12, 10],
  place_suburb: ["interpolate", ["linear"], ["zoom"], 8, 9, 12, 10],
  place_village: ["interpolate", ["exponential", 1.2], ["zoom"], 7, 10, 11, 12],
  place_town: ["interpolate", ["exponential", 1.2], ["zoom"], 7, 12, 11, 14],
  place_city: ["interpolate", ["exponential", 1.2], ["zoom"], 4, 11, 7, 13, 11, 18],
  place_city_large: ["interpolate", ["exponential", 1.2], ["zoom"], 4, 12, 7, 14, 11, 20],
};

const WATERWAY_WIDTH: unknown[] = [
  "interpolate",
  ["exponential", 1.4],
  ["zoom"],
  6,
  ["match", ["get", "class"], "river", 2.4, "canal", 1.8, 0.8],
  10,
  ["match", ["get", "class"], "river", 5.5, "canal", 3.4, 1.6],
  14,
  ["match", ["get", "class"], "river", 9, "canal", 5.5, 2.8],
];

function set(style: StyleSpecification, group: "paint" | "layout", layerId: string, prop: string, value: string | number | unknown[]): void {
  const layer = style.layers.find((l) => l.id === layerId) as Record<string, unknown> | undefined;
  if (layer) layer[group] = { ...(layer[group] as object | undefined), [prop]: value };
}

const setPaint = (style: StyleSpecification, layerId: string, prop: string, value: string | number | unknown[]) => set(style, "paint", layerId, prop, value);
const setLayout = (style: StyleSpecification, layerId: string, prop: string, value: string | number | unknown[]) => set(style, "layout", layerId, prop, value);

/** Farbe der Flusslinien von `emphasizeOsmWater`, auch für `earlierWaterwayLayers`. */
export const osmWaterLineColor = (theme: MapTheme) => (theme === "dark" ? WATER_LINE : LIGHT_WATER_LINE);

/** Gewässer der Standardkarte kräftig blau und breiter, für Apps, in denen Gewässer das Thema sind. */
export function emphasizeOsmWater(style: StyleSpecification, theme: MapTheme): StyleSpecification {
  const dark = theme === "dark";
  setPaint(style, "water", "fill-color", dark ? WATER : LIGHT_WATER);
  setPaint(style, "water", "fill-opacity", 1);
  setPaint(style, "waterway", "line-color", osmWaterLineColor(theme));
  setPaint(style, "waterway", "line-width", WATERWAY_WIDTH);
  setPaint(style, "waterway", "line-opacity", 1);
  if (dark) {
    setPaint(style, "water_name", "text-color", WATER_LABEL);
    setPaint(style, "water_name", "text-halo-color", LABEL_HALO);
    setPaint(style, "water_name", "text-halo-width", 1.2);
    return style;
  }
  for (const id of ["water_name_point_label", "water_name_line_label", "waterway_line_label"]) {
    setPaint(style, id, "text-color", LIGHT_WATER_LABEL);
    setPaint(style, id, "text-halo-color", "#ffffff");
    setPaint(style, id, "text-halo-width", 1.6);
  }
  return style;
}

/** OpenFreeMap Dark hält Ortsnamen auf einer Schriftgröße; hier bekommen sie die Stufung der hellen Karte und mehr Kontrast. */
export function adaptOsmStyle(style: StyleSpecification, theme: MapTheme): StyleSpecification {
  if (theme !== "dark") return style;
  setPaint(style, "background", "background-color", "#10141a");
  for (const [id, size] of Object.entries(PLACE_TEXT_SIZE)) {
    setLayout(style, id, "text-size", size);
  }
  for (const id of ["place_village", "place_town", "place_city", "place_city_large"]) {
    setLayout(style, id, "text-transform", "none");
  }
  setLayout(style, "place_city_large", "text-font", ["Noto Sans Bold"]);
  for (const id of ["highway_name_other", "highway_name_motorway"]) {
    setPaint(style, id, "text-color", LABEL);
    setPaint(style, id, "text-halo-color", LABEL_HALO);
    setPaint(style, id, "text-halo-width", 1.4);
  }
  for (const id of [
    "place_other",
    "place_suburb",
    "place_village",
    "place_town",
    "place_city",
    "place_city_large",
    "place_state",
    "place_country_other",
    "place_country_minor",
    "place_country_major",
  ]) {
    setPaint(style, id, "text-color", LABEL);
    setPaint(style, id, "text-halo-color", LABEL_HALO);
    setPaint(style, id, "text-halo-width", 1.5);
  }
  for (const id of ["highway_path", "highway_minor", "highway_major_subtle", "highway_motorway_subtle"]) {
    setPaint(style, id, "line-color", ROAD);
  }
  for (const id of ["highway_major_casing", "highway_motorway_casing"]) {
    setPaint(style, id, "line-color", CASING);
  }
  setPaint(style, "highway_major_inner", "line-color", ROAD_STRONG);
  setPaint(style, "highway_motorway_inner", "line-color", [
    "interpolate",
    ["linear"],
    ["zoom"],
    5.8,
    "hsla(210,18%,86%,0.85)",
    6,
    ROAD_STRONG,
  ]);
  for (const id of ["railway", "railway_minor", "railway_transit"]) {
    setPaint(style, id, "line-color", ROAD);
  }
  for (const id of ["boundary_state", "boundary_country_z0-4", "boundary_country_z5-"]) {
    setPaint(style, id, "line-color", BOUNDARY);
  }
  setPaint(style, "landuse_residential", "fill-color", "#222833");
  setPaint(style, "landcover_wood", "fill-color", "#1c3330");
  setPaint(style, "landuse_park", "fill-color", "#1a302c");
  setPaint(style, "building", "fill-outline-color", "#3c4656");
  return style;
}
