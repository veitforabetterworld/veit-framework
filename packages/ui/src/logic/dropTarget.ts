export type DropRect = { x: number; y: number; width: number; height: number };
export type DropItem = DropRect & { key: string };
export type DropZone = DropRect & { id: string; items: readonly DropItem[] };
export type DropTarget = { zone: string; index: number };

const distance = ({ x, y, width, height }: DropRect, point: { x: number; y: number }) =>
  Math.hypot(Math.max(x - point.x, 0, point.x - x - width), Math.max(y - point.y, 0, point.y - y - height));

/**
 * Wohin etwas fällt: in den nächsten Bereich, dort vor den ersten Eintrag, der in Leserichtung hinter dem Zeiger liegt.
 * `index` zählt ohne den gezogenen Eintrag. Mit `grid` stehen mehrere Einträge nebeneinander.
 */
export function dropTarget(zones: readonly DropZone[], point: { x: number; y: number }, dragged: string, grid: boolean): DropTarget | null {
  let zone: DropZone | undefined;
  for (const candidate of zones) if (!zone || distance(candidate, point) < distance(zone, point)) zone = candidate;
  if (!zone) return null;
  const items = zone.items.filter((item) => item.key !== dragged);
  const behind = items.findIndex(({ x, y, width, height }) => point.y < y || (point.y <= y + height && (grid ? point.x < x + width / 2 : point.y < y + height / 2)));
  return { zone: zone.id, index: behind < 0 ? items.length : behind };
}

export type KeyStep = 'up' | 'down' | 'left' | 'right';

/** Dasselbe mit der Tastatur: im Bereich nach oben und unten, daneben in den Nachbarn. `null`: dort geht es nicht weiter. */
export function dropStep(zones: readonly { id: string; keys: readonly string[] }[], key: string, step: KeyStep, grid: boolean): DropTarget | null {
  const at = zones.findIndex(({ keys }) => keys.includes(key));
  if (at < 0) return null;
  const zone = zones[at]!;
  const index = zone.keys.indexOf(key);
  if (grid || step === 'up' || step === 'down') {
    const next = index + (step === 'up' || step === 'left' ? -1 : 1);
    return next < 0 || next >= zone.keys.length ? null : { zone: zone.id, index: next };
  }
  const neighbour = zones[at + (step === 'left' ? -1 : 1)];
  return neighbour ? { zone: neighbour.id, index: Math.min(index, neighbour.keys.length) } : null;
}
