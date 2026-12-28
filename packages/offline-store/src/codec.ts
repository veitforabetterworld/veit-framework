/** JSON that keeps `Date`, `undefined` in arrays and `bigint`, as an oRPC answer may contain them. */
const TAG = '$veit';

function pack(value: unknown): unknown {
  if (value instanceof Date) return { [TAG]: 'date', v: Number.isNaN(value.getTime()) ? null : value.toISOString() };
  if (typeof value === 'bigint') return { [TAG]: 'bigint', v: String(value) };
  if (Array.isArray(value)) return value.map((item) => (item === undefined ? { [TAG]: 'undefined' } : pack(item)));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) if (item !== undefined) out[key] = pack(item);
    // An own key with the name of the tag must not be taken for a tag.
    return TAG in out ? { [TAG]: 'object', v: Object.entries(out) } : out;
  }
  return value;
}

function unpack(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(unpack);
  if (value === null || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>;
  switch (source[TAG]) {
    case undefined:
      return Object.fromEntries(Object.entries(source).map(([key, item]) => [key, unpack(item)]));
    case 'date':
      return new Date(source.v === null ? Number.NaN : (source.v as string));
    case 'bigint':
      return BigInt(source.v as string);
    case 'object':
      return Object.fromEntries((source.v as [string, unknown][]).map(([key, item]) => [key, unpack(item)]));
    default:
      return undefined;
  }
}

export function encodeOffline(value: unknown): string {
  return JSON.stringify(value === undefined ? { [TAG]: 'undefined' } : pack(value));
}

export function decodeOffline<T = unknown>(text: string): T {
  return unpack(JSON.parse(text)) as T;
}
