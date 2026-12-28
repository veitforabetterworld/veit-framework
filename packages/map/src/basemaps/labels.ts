import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';

/**
 * Map labels in the language of the person: the name in that language, else the local one, with its Latin spelling where
 * the local script is another. Only touches labels of the OpenMapTiles schema, which ask for the English name.
 */
export function localizeLabels(style: StyleSpecification, locale: string): StyleSpecification {
  const own = `name:${locale.split('-')[0]}`;
  const layers = style.layers.map((layer) => {
    if (layer.type !== 'symbol' || !JSON.stringify(layer.layout?.['text-field'] ?? null).includes('"name_en"')) return layer;
    const text: ExpressionSpecification = [
      'case',
      ['has', own],
      ['get', own],
      ['all', ['has', 'name:latin'], ['has', 'name:nonlatin']],
      ['concat', ['get', 'name:latin'], layer.layout?.['symbol-placement'] === 'line' ? ' ' : '\n', ['get', 'name:nonlatin']],
      ['get', 'name'],
    ];
    return { ...layer, layout: { ...layer.layout, 'text-field': text } };
  });
  return { ...style, layers };
}
