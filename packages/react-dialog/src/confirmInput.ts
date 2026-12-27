/** Eingabe in einer Rückfrage: ein Name („Neuer Ordner“) oder ein Text, der genau so eingetippt werden muss. */
export type VeitConfirmInput = {
  /** Beschriftung des Felds; ohne sie gilt der Titel. */
  label?: string;
  placeholder?: string;
  initialValue?: string;
  /** Bestätigen erst, wenn genau das eingetippt ist, z. B. die E-Mail-Adresse beim Löschen des Kontos. */
  expected?: string;
  /** Groß-/Kleinschreibung bei `expected` ignorieren (z. B. E-Mail-Adressen). */
  caseInsensitive?: boolean;
};

/** Reicht die Eingabe? Leerraum am Rand zählt nicht; leer reicht nie. */
export function confirmInputMatches(value: string, input: VeitConfirmInput): boolean {
  const given = value.trim();
  if (given === '') return false;
  if (input.expected == null) return true;
  const expected = input.expected.trim();
  return input.caseInsensitive ? given.toLocaleLowerCase() === expected.toLocaleLowerCase() : given === expected;
}
