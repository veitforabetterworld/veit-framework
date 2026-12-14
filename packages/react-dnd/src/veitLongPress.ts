export type VeitLongPressPointer = 'mouse' | 'touch' | 'pen';

/** Langes Drücken gibt es nur für Finger und Stift; die Maus nutzt Kontrollkästchen bzw. Kontextmenü. */
export function veitLongPressArmed(pointer: string): boolean {
  return pointer === 'touch' || pointer === 'pen';
}

/** Hat sich der Finger während des Haltens weiter als die Toleranz bewegt (dann scrollt er, kein langes Drücken)? */
export function veitLongPressMoved(
  start: { x: number; y: number },
  point: { x: number; y: number },
  tolerancePx: number,
): boolean {
  return Math.hypot(point.x - start.x, point.y - start.y) > tolerancePx;
}
