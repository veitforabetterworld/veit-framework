/** Runde Werte für die Achse, die `min` bis `max` abdecken: 0, 50, 100 … Immer mit der Null. */
export function niceTicks(min: number, max: number, count: number): number[] {
  const low = Math.min(0, min);
  const high = Math.max(0, max) || (low === 0 ? 1 : 0);
  const raw = (high - low) / Math.max(1, count - 1);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= raw * 0.999)!;
  const ticks: number[] = [];
  for (let n = Math.floor(low / step + 1e-9); n <= Math.ceil(high / step - 1e-9); n += 1) ticks.push(Number((n * step).toPrecision(12)));
  return ticks;
}

/** Gleichmäßig verteilte Stellen, Anfang und Ende dabei. */
export function pickIndices(length: number, count: number): number[] {
  if (length <= count) return Array.from({ length }, (_, index) => index);
  return [...new Set(Array.from({ length: count }, (_, n) => Math.round((n / (count - 1)) * (length - 1))))];
}

/** Zeichenweg durch die Werte; `step`: der Wert gilt bis zum nächsten Punkt (Kontostand). */
export function linePath(values: readonly number[], x: (index: number) => number, y: (value: number) => number, step: boolean): string {
  return values
    .map((value, index) => {
      const [px, py] = [x(index).toFixed(1), y(value).toFixed(1)];
      if (index === 0) return `M${px},${py}`;
      return step ? `L${px},${y(values[index - 1]!).toFixed(1)}L${px},${py}` : `L${px},${py}`;
    })
    .join('');
}
