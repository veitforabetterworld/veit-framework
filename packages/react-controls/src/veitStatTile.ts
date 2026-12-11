/** Texte von `VeitStatTile` (Screenreader: Richtung der Veränderung). */
export type VeitStatTileTexts = {
  up: string;
  down: string;
  flat: string;
};

export type VeitStatTileLocale = 'de' | 'en';

export const veitStatTileTexts: Record<VeitStatTileLocale, VeitStatTileTexts> = {
  de: { up: 'gestiegen', down: 'gesunken', flat: 'unverändert' },
  en: { up: 'up', down: 'down', flat: 'unchanged' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitStatTileTextsFor(locale: string | undefined): VeitStatTileTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitStatTileTexts.de : veitStatTileTexts.en;
}

/** Kürzel für Tausend, wo CLDR in der kurzen Kompaktform keins hat (Deutsch: 4800 € bleibt sonst 4800 €). */
const THOUSAND: Record<string, string> = { de: 'Tsd.' };

/**
 * Die Schreibweisen eines Zahlenwerts vom längsten zum kürzesten: wie angegeben (`12.480,20 €`), ohne Nachkommastellen
 * (`12.480 €`) und kompakt (`12,5 Tsd. €`, `1,3 Mio. €`). Gleiche Schreibweisen fallen weg. `VeitStatTile` zeigt die
 * erste, die passt.
 */
export function formatVeitStatValue(value: number, locale?: string, format?: Intl.NumberFormatOptions): string[] {
  const full = new Intl.NumberFormat(locale, format).format(value);
  const rounded = new Intl.NumberFormat(locale, { ...format, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);
  const compact = formatVeitCompactNumber(value, locale, format);
  return [...new Set([full, rounded, compact])];
}

/** Kompakte Zahl mit höchstens einer Nachkommastelle; Tausender auch auf Deutsch gekürzt (`4,8 Tsd. €`). */
export function formatVeitCompactNumber(value: number, locale?: string, format?: Intl.NumberFormatOptions): string {
  const options: Intl.NumberFormatOptions = {
    ...format,
    notation: 'compact',
    compactDisplay: 'short',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  };
  const nf = new Intl.NumberFormat(locale, options);
  const parts = nf.formatToParts(value);
  const resolved = nf.resolvedOptions().locale;
  const thousand = THOUSAND[resolved.split('-')[0]?.toLowerCase() ?? ''];
  const abs = Math.abs(value);
  if (thousand == null || abs < 1000 || abs >= 1_000_000 || parts.some((p) => p.type === 'compact')) {
    return parts.map((p) => p.value).join('');
  }
  const scaled = new Intl.NumberFormat(locale, { ...format, minimumFractionDigits: 0, maximumFractionDigits: 1 }).formatToParts(
    value / 1000,
  );
  // Kürzel direkt hinter die Zahl (vor Währung oder Einheit).
  let last = -1;
  scaled.forEach((p, i) => {
    if (p.type === 'integer' || p.type === 'fraction' || p.type === 'decimal' || p.type === 'group') last = i;
  });
  const out = scaled.map((p) => p.value);
  out.splice(last + 1, 0, ` ${thousand}`);
  return out.join('');
}
