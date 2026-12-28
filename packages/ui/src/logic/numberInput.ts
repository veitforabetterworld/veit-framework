/** Dezimalzeichen der Sprache. */
export const decimalSign = (locale: string): string => (1.5).toLocaleString(locale).replace(/\d/g, '') || '.';

export const numberToInput = (value: number, locale: string): string => String(value).replace('.', decimalSign(locale));

/** Getippte Zahl mit Komma oder Punkt; `null`, wenn sie unvollständig ist oder außerhalb von `min` und `max` liegt. */
export function numberFromInput(text: string, min: number, max: number): number | null {
  const clean = text.trim().replace(',', '.');
  const value = /\d/.test(clean) ? Number(clean) : NaN;
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** Nächster Wert der Plus- und Minus-Knöpfe, auf Vielfache von `step`. */
export function steppedNumber(value: number, step: number, direction: 1 | -1, min: number, max: number): number {
  const next = direction > 0 ? Math.floor(value / step + 1e-9) + 1 : Math.ceil(value / step - 1e-9) - 1;
  return Math.max(min, Math.min(max, Number((next * step).toFixed(6))));
}
