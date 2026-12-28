/** Region as `@veit/map-regions` lists it. Without `build` it cannot be downloaded yet. */
export type RegionListItem = {
  id: string;
  parent: string | null;
  name: string;
  /** Outline: polygons of one ring each, `[lng, lat]`. Only regions that can be downloaded have one. */
  area?: [number, number][][];
  /** What a download consists of. `version` is the day of the map. */
  build?: { version: string; bytes: number; files: RegionFile[] };
};

/** `hessen-20261227.pmtiles` (map), `….places` (search), `E5_N50-20261226.rd5` (routing, shared by neighbouring regions). */
export type RegionFile = { file: string; bytes: number };
export type RegionFileKind = 'pmtiles' | 'places' | 'rd5';
export const fileKind = (file: string) => file.slice(file.lastIndexOf('.') + 1) as RegionFileKind;

export const WORLD_REGION = 'world';
export type LngLat = readonly [lng: number, lat: number];
/** `[west, south, east, north]` */
export type Bounds = readonly [number, number, number, number];

export type RegionNode = RegionListItem & { children: RegionNode[] };

/** Tree in the order of the names; groups in which nothing can be downloaded are left out. */
export function buildRegionTree(list: readonly RegionListItem[], locale?: string): RegionNode[] {
  const children = new Map<string | null, RegionListItem[]>();
  for (const region of list) {
    if (region.id === WORLD_REGION) continue;
    const siblings = children.get(region.parent);
    if (siblings) siblings.push(region);
    else children.set(region.parent, [region]);
  }
  const nodes = (parent: string | null): RegionNode[] =>
    (children.get(parent) ?? [])
      .map((region) => ({ ...region, children: nodes(region.id) }))
      .filter((node) => node.build || node.children.length > 0)
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  return nodes(null);
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Regions whose name, or the name of a group above, contains the text; with the names above for display. */
export function searchRegions(nodes: readonly RegionNode[], text: string): Array<{ region: RegionNode; path: string[] }> {
  const wanted = plain(text.trim());
  const found: Array<{ region: RegionNode; path: string[] }> = [];
  const visit = (node: RegionNode, path: string[], above: boolean) => {
    const hit = above || plain(node.name).includes(wanted);
    if (hit && node.build) found.push({ region: node, path });
    for (const child of node.children) visit(child, [...path, node.name], hit);
  };
  if (wanted) for (const node of nodes) visit(node, [], false);
  return found;
}

function inRing([x, y]: LngLat, ring: readonly LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const regionContains = (region: Pick<RegionListItem, 'area'>, point: LngLat): boolean =>
  (region.area ?? []).some((ring) => inRing(point, ring));

/** Whether the rectangle and the region share a point. */
export function regionTouches(region: Pick<RegionListItem, 'area'>, [west, south, east, north]: Bounds): boolean {
  const corners: LngLat[] = [[west, south], [east, south], [east, north], [west, north]];
  return (region.area ?? []).some((ring) => {
    if (corners.some((corner) => inRing(corner, ring))) return true;
    return ring.some(([x, y], i) => {
      if (x >= west && x <= east && y >= south && y <= north) return true;
      const next = ring[(i + 1) % ring.length]!;
      return corners.some((corner, c) => crosses([x, y], next, corner, corners[(c + 1) % 4]!));
    });
  });
}

function crosses(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  const side = (p: LngLat, q: LngLat, r: LngLat) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

export function tileBounds(z: number, x: number, y: number): Bounds {
  const n = 2 ** z;
  const lat = (row: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / n))) * 180) / Math.PI;
  return [(x / n) * 360 - 180, lat(y + 1), ((x + 1) / n) * 360 - 180, lat(y)];
}
