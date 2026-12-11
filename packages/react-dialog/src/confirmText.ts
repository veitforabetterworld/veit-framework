/** Eingabe-Bestätigung für {@link VeitConfirmDialog} (z. B. „Gib deine E-Mail-Adresse ein“). */
export type VeitConfirmText = {
  /** Beschriftung des Eingabefelds. */
  label: string;
  /** Text, der eingetippt werden muss. */
  expected: string;
  /** Groß-/Kleinschreibung ignorieren (z. B. E-Mail-Adressen). */
  caseInsensitive?: boolean;
};

/** Passt die Eingabe? Leerraum am Rand zählt nicht; ein leerer Erwartungswert passt nie. */
export function veitConfirmTextMatches(
  input: string,
  confirm: Pick<VeitConfirmText, 'expected' | 'caseInsensitive'>,
): boolean {
  const expected = confirm.expected.trim();
  if (expected === '') return false;
  const given = input.trim();
  return confirm.caseInsensitive ? given.toLocaleLowerCase() === expected.toLocaleLowerCase() : given === expected;
}
