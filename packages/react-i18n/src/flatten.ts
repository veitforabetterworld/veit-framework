/** Verschachtelter Katalog, wie ihn JSON-Dateien oft haben (`{ "nav": { "home": "Start" } }`). */
export type VeitNestedCatalog = { [key: string]: string | number | boolean | null | VeitNestedCatalog | readonly unknown[] };

/**
 * Macht einen verschachtelten Katalog flach: `{ nav: { home: 'Start' } }` → `{ 'nav.home': 'Start' }`. Listen werden
 * mit dem Index geschlüsselt (`steps.0`), Zahlen und Wahrheitswerte zu Text, `null` fällt weg. Das Ergebnis geht so
 * in `createVeitI18n({ catalogs })` und in `i18n-sync.mjs`.
 */
export function flattenVeitCatalog(nested: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') out[path] = value;
    else if (typeof value === 'number' || typeof value === 'boolean') out[path] = String(value);
    else if (Array.isArray(value)) value.forEach((item, index) => walk(item, path ? `${path}.${index}` : String(index)));
    else if (typeof value === 'object' && value !== null) {
      for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
    }
  };
  walk(nested, prefix);
  return out;
}
