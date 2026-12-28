const LETTERS: Record<string, string> = { ß: 'ss', ø: 'o', ł: 'l', đ: 'd', æ: 'a', œ: 'o', ı: 'i', þ: 'th', ð: 'd' };

/**
 * Words of a name in the form they are compared in: without case and accents, umlauts also in their two-letter form
 * (`Müller` = `Mueller`), and every way to write "street" in German the same (`Hauptstraße` = `Hauptstr.`).
 */
export function words(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[ßøłđæœıþð]/g, (letter) => LETTERS[letter]!)
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  ).map((word) => word.replace(/([aou])e/g, '$1').replace(/strasse$/, 'str'));
}

/** `12`, `12a`, `12-14`: a number that can be the one of a house. */
export const isHouseNumber = (word: string): boolean => /^\d{1,4}\p{L}?$/u.test(word);
export const houseNumber = (text: string): string => text.toLowerCase().replace(/\s+/g, '');

/** Position of a house from the list of a street, in 1e-5 degrees from the street. */
export function findHouse(houses: string, number: string): [name: string, lng: number, lat: number] | null {
  const parts = houses.split(' ');
  for (let i = 0; i < parts.length; i += 3) if (houseNumber(parts[i]!) === number) return [parts[i]!, Number(parts[i + 1]), Number(parts[i + 2])];
  return null;
}
