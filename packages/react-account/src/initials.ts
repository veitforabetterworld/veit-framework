/** „Ada Lovelace“ → „AL“, höchstens zwei Buchstaben. */
export const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .map((part) => [...part][0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
