/** Routingkacheln von BRouter: 5° × 5°, benannt nach der Südwestecke (`E5_N45.rd5`). */
export type SegmentBounds = { west: number; south: number; east: number; north: number };

const SIZE = 5;

export function segmentName(lng: number, lat: number): string {
  const west = Math.floor(lng / SIZE) * SIZE;
  const south = Math.floor(lat / SIZE) * SIZE;
  return `${west < 0 ? `W${-west}` : `E${west}`}_${south < 0 ? `S${-south}` : `N${south}`}.rd5`;
}

/** Alle Kacheln, die den Ausschnitt berühren. */
export function segmentsForBounds({ west, south, east, north }: SegmentBounds): string[] {
  const names: string[] = [];
  for (let lat = Math.floor(south / SIZE) * SIZE; lat < north; lat += SIZE) {
    for (let lng = Math.floor(west / SIZE) * SIZE; lng < east; lng += SIZE) names.push(segmentName(lng, lat));
  }
  return names;
}
