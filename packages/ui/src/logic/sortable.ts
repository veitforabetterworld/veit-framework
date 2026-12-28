/** Eine Zeile der sortierbaren Liste. `min` und `max` begrenzen, wie tief sie stehen darf. */
export type SortRow = { depth: number; min: number; max: number };

/** Stelle in der Liste ohne den gezogenen Block, mit den dort möglichen Tiefen. */
export type SortSlot = { index: number; lo: number; hi: number };

/** Die Zeile und alles darunter Eingerückte wandern zusammen. */
export function sortBlock(rows: readonly SortRow[], from: number): number {
  let count = 1;
  while (from + count < rows.length && rows[from + count]!.depth > rows[from]!.depth) count += 1;
  return count;
}

const without = <T>(rows: readonly T[], from: number, count: number): T[] => [...rows.slice(0, from), ...rows.slice(from + count)];

/** Wo der Block hin darf: höchstens eine Stufe unter die Zeile davor und nie zwischen eine Zeile und ihre Kinder. */
export function sortSlots(rows: readonly SortRow[], from: number): SortSlot[] {
  const rest = without(rows, from, sortBlock(rows, from));
  const { min, max } = rows[from]!;
  return Array.from({ length: rest.length + 1 }, (_, index) => ({
    index,
    lo: Math.max(min, rest[index]?.depth ?? 0),
    hi: Math.min(max, index > 0 ? rest[index - 1]!.depth + 1 : 0),
  })).filter(({ lo, hi }) => lo <= hi);
}

const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

/** Nächste erlaubte Stelle, wenn der Block um `dy` verschoben ist; `steps` Einrückungen nach rechts. */
export function sortTarget(rows: readonly SortRow[], heights: readonly number[], from: number, dy: number, steps: number): { index: number; depth: number } {
  const rest = without(heights, from, sortBlock(rows, from));
  const tops = [0];
  for (const height of rest) tops.push(tops.at(-1)! + height);
  const top = tops[from]! + dy;
  const best = sortSlots(rows, from).reduce((a, b) => (Math.abs(tops[b.index]! - top) < Math.abs(tops[a.index]! - top) ? b : a));
  return { index: best.index, depth: clamp(rows[from]!.depth + steps, best.lo, best.hi) };
}

/** Ein Schritt mit der Tastatur; `null`, wenn es dort nicht weitergeht. */
export function sortStep(rows: readonly SortRow[], from: number, step: 'up' | 'down' | 'in' | 'out'): { index: number; depth: number } | null {
  const slots = sortSlots(rows, from);
  const depth = rows[from]!.depth;
  if (step === 'in' || step === 'out') {
    const slot = slots.find(({ index }) => index === from);
    const next = depth + (step === 'in' ? 1 : -1);
    return slot && next >= slot.lo && next <= slot.hi ? { index: from, depth: next } : null;
  }
  const slot = step === 'up' ? slots.filter(({ index }) => index < from).at(-1) : slots.find(({ index }) => index > from);
  return slot ? { index: slot.index, depth: clamp(depth, slot.lo, slot.hi) } : null;
}

export type SortedRow<T> = { item: T; depth: number };

/** Ergebnis: alle Zeilen neu, dazu wo der Eintrag jetzt steht. */
export type SortResult<T> = {
  rows: SortedRow<T>[];
  moved: T;
  /** Der Eintrag, unter dem er eingerückt ist. */
  parent: T | null;
  /** Alle Einträge direkt unter `parent` in neuer Reihenfolge, der verschobene dabei. */
  siblings: T[];
};

export function sortApply<T>(rows: readonly SortedRow<T>[], from: number, count: number, to: { index: number; depth: number }): SortResult<T> {
  const delta = to.depth - rows[from]!.depth;
  const block = rows.slice(from, from + count).map((row) => ({ ...row, depth: row.depth + delta }));
  const next = without(rows, from, count);
  next.splice(to.index, 0, ...block);
  let parent = to.index - 1;
  while (parent >= 0 && next[parent]!.depth >= to.depth) parent -= 1;
  const siblings: T[] = [];
  for (let i = parent + 1; i < next.length && next[i]!.depth >= to.depth; i += 1) if (next[i]!.depth === to.depth) siblings.push(next[i]!.item);
  return { rows: next, moved: rows[from]!.item, parent: next[parent]?.item ?? null, siblings };
}
