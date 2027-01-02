export type VeitTableSort = { column: string; descending: boolean };
export type SortValue = string | number | null | undefined;

/** Leeres steht immer unten, Zahlen in Texten nach ihrem Wert („9“ vor „10“). */
export function sortRows<T>(rows: readonly T[], value: (row: T) => SortValue, descending: boolean, locale: string): T[] {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  const empty = (v: SortValue) => v == null || v === '';
  return rows
    .map((row, index) => ({ row, index, v: value(row) }))
    .sort((a, b) => {
      if (empty(a.v) || empty(b.v)) return Number(empty(a.v)) - Number(empty(b.v)) || a.index - b.index;
      const order = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : collator.compare(String(a.v), String(b.v));
      return (descending ? -order : order) || a.index - b.index;
    })
    .map(({ row }) => row);
}
