import type { VeitPoint } from './canvasGestures.js';

/** Linienzug als SVG-Pfad; ein einzelner Punkt wird ein kurzer Strich, sonst bliebe er unsichtbar. */
export function strokePath(stroke: readonly VeitPoint[]): string {
  const points = stroke.length === 1 ? [stroke[0]!, { x: stroke[0]!.x + 0.1, y: stroke[0]!.y }] : stroke;
  return points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join('');
}

/** Erkannten Text hinter den bisherigen setzen, mit genau einem Trenner. */
export function appendText(text: string, added: string): string {
  const next = added.trim();
  return !next || !text || /\s$/.test(text) ? text + next : `${text} ${next}`;
}
