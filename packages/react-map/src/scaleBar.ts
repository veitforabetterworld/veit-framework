/** Meter je Pixel bei `zoom` (Kacheln mit 512 px) auf der Breite `lat`. */
export const metersPerPixel = (zoom: number, lat: number): number => (78271.51696 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

/** Längster runder Balken (1, 2, 5 mal Zehnerpotenz) bis `maxPx`. */
export function scaleBar(zoom: number, lat: number, maxPx = 96): { width: number; label: string } {
  const perPixel = metersPerPixel(zoom, lat);
  const most = perPixel * maxPx;
  const power = 10 ** Math.floor(Math.log10(most));
  const meters = [5, 2, 1].map((step) => step * power).find((value) => value <= most) ?? power;
  const label = meters >= 1000 ? `${meters / 1000} km` : meters >= 1 ? `${meters} m` : `${Math.round(meters * 100)} cm`;
  return { width: Math.round(meters / perPixel), label };
}
