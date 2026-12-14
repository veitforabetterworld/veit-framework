/**
 * Erster Buchstabe für Avatar-Platzhalter (kein E-Mail-Bezug).
 * Optional `labelOverride` (z. B. „Du“), wenn kein Anzeigename gesetzt ist.
 */
export function veitPersonAvatarInitial(
  displayName: string | null | undefined,
  labelOverride?: string | null,
): string {
  const d = displayName?.trim() ?? '';
  if (d.length > 0) return d.charAt(0).toUpperCase();
  const o = typeof labelOverride === 'string' ? labelOverride.trim() : '';
  if (o.length > 0) return o.charAt(0).toUpperCase();
  return '?';
}

/**
 * Initialen für den Avatar: erster Buchstabe des ersten und des letzten Worts („Anna Maria Schmidt“ → „AS“), ein
 * Wort → ein Buchstabe; leer → „?“.
 */
export function veitPersonInitials(name: string | null | undefined): string {
  const words = (name ?? '')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter((w) => w.length > 0);
  if (words.length === 0) return '?';
  const first = Array.from(words[0]!)[0]!;
  if (words.length === 1) return first.toUpperCase();
  const last = Array.from(words[words.length - 1]!)[0]!;
  return `${first}${last}`.toUpperCase();
}
