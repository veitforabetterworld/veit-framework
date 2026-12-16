/**
 * Sterne-Bewertung ohne React: Füllung je Stern, Tastatur der Eingabe, Texte. Tests in `veitRatingLogic.test.ts`.
 * Herkunft: Lampdesigner (`components/Stars.tsx`).
 */

/** Höchste Bewertung (fest). */
export const VEIT_RATING_MAX = 5;

export type VeitRatingFill = 0 | 0.25 | 0.5 | 0.75 | 1;

/** Füllung von Stern `star` (1 … 5) bei Durchschnitt `value`, auf Viertel gerundet. */
export function veitRatingFill(value: number, star: number): VeitRatingFill {
  const quarter = Math.round((value - (star - 1)) * 4) / 4;
  return Math.min(1, Math.max(0, quarter)) as VeitRatingFill;
}

/**
 * Tastatur der Eingabe (Radiogruppe): Pfeile ändern um einen Stern, Pos1/Ende springen, Entf/Rücktaste/0 nimmt die
 * Bewertung zurück. `undefined` = Taste gehört nicht der Gruppe.
 */
export function veitRatingKeyStep(value: number | null, key: string): number | null | undefined {
  const current = value ?? 0;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return Math.min(VEIT_RATING_MAX, current + 1);
    case 'ArrowLeft':
    case 'ArrowDown':
      return current <= 1 ? 1 : current - 1;
    case 'Home':
      return 1;
    case 'End':
      return VEIT_RATING_MAX;
    case 'Delete':
    case 'Backspace':
    case '0':
      return null;
    default:
      if (/^[1-5]$/.test(key)) return Number(key);
      return undefined;
  }
}

/** Antippen eines Sterns: derselbe Stern noch einmal nimmt die Bewertung zurück. */
export function veitRatingToggle(value: number | null, star: number): number | null {
  return value === star ? null : star;
}

/** Texte von `VeitRating` und `VeitRatingInput`; `{value}`, `{count}`, `{stars}` werden ersetzt. */
export type VeitRatingTexts = {
  /** Ohne Bewertungen. */
  empty: string;
  /** Screenreader: Durchschnitt ohne Anzahl. */
  summary: string;
  /** Screenreader: Durchschnitt mit Anzahl (eine Bewertung). */
  summaryOne: string;
  /** Screenreader: Durchschnitt mit Anzahl. */
  summaryMany: string;
  /** Name eines Sterns in der Eingabe (ein Stern). */
  starOne: string;
  /** Name eines Sterns in der Eingabe. */
  starMany: string;
  /** Name der Eingabe-Gruppe. */
  group: string;
};

export const veitRatingTexts: Record<'de' | 'en', VeitRatingTexts> = {
  de: {
    empty: 'Noch keine Bewertung',
    summary: '{value} von 5 Sternen',
    summaryOne: '{value} von 5 Sternen, 1 Bewertung',
    summaryMany: '{value} von 5 Sternen, {count} Bewertungen',
    starOne: '1 Stern',
    starMany: '{stars} Sterne',
    group: 'Bewertung',
  },
  en: {
    empty: 'No ratings yet',
    summary: '{value} out of 5 stars',
    summaryOne: '{value} out of 5 stars, 1 rating',
    summaryMany: '{value} out of 5 stars, {count} ratings',
    starOne: '1 star',
    starMany: '{stars} stars',
    group: 'Rating',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitRatingTextsFor(locale: string | undefined): VeitRatingTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitRatingTexts.de : veitRatingTexts.en;
}

/** Platzhalter `{name}` ersetzen. */
export function veitFillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

/** Zugänglicher Name der Anzeige. */
export function veitRatingSummary(
  texts: VeitRatingTexts,
  formattedValue: string,
  count: number | undefined,
): string {
  if (count === undefined) return veitFillTemplate(texts.summary, { value: formattedValue });
  return veitFillTemplate(count === 1 ? texts.summaryOne : texts.summaryMany, { value: formattedValue, count });
}

/** Name eines Sterns in der Eingabe. */
export function veitRatingStarLabel(texts: VeitRatingTexts, stars: number): string {
  return veitFillTemplate(stars === 1 ? texts.starOne : texts.starMany, { stars });
}
