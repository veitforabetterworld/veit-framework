/** Codeblock ohne React: Randschatten aus der Scroll-Position, Texte. Tests in `veitCodeBlockLogic.test.ts`. */

/** Wie lange „Kopiert“ stehen bleibt (ms, fest). */
export const VEIT_CODE_BLOCK_COPIED_MS = 2000;

/** Welche Ränder einen Schatten bekommen: dort liegt noch Code außerhalb des sichtbaren Bereichs. */
export function veitScrollEdges(box: { scrollLeft: number; scrollWidth: number; clientWidth: number }): {
  start: boolean;
  end: boolean;
} {
  const overflow = box.scrollWidth - box.clientWidth;
  if (overflow <= 1) return { start: false, end: false };
  // Rechts-nach-links liefert negative scrollLeft; der Betrag zählt.
  const left = Math.abs(box.scrollLeft);
  return { start: left > 1, end: left < overflow - 1 };
}

/** Texte von `VeitCodeBlock`. */
export type VeitCodeBlockTexts = {
  copy: string;
  copied: string;
  copyFailed: string;
};

export const veitCodeBlockTexts: Record<'de' | 'en', VeitCodeBlockTexts> = {
  de: { copy: 'Kopieren', copied: 'Kopiert', copyFailed: 'Kopieren nicht möglich' },
  en: { copy: 'Copy', copied: 'Copied', copyFailed: 'Could not copy' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitCodeBlockTextsFor(locale: string | undefined): VeitCodeBlockTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitCodeBlockTexts.de : veitCodeBlockTexts.en;
}
