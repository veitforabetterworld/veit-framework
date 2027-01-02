const two = (n: number) => String(n).padStart(2, '0');

/** Kalendertag in Ortszeit, `2027-01-31`. */
export const localDay = (date: Date) => `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
/** Uhrzeit in Ortszeit, `18:30`. */
export const localTime = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;

/** Mittag des Tages: dort verschiebt auch eine Zeitumstellung das Datum nicht. */
export function dayOf(text: string): Date | null {
  const [, year, month, day] = /^(\d{4})-(\d\d)-(\d\d)/.exec(text) ?? [];
  return year ? new Date(Number(year), Number(month) - 1, Number(day), 12) : null;
}

export function timeOf(text: string): Date | null {
  const [, hours, minutes] = /^(\d\d):(\d\d)/.exec(text) ?? [];
  if (!hours) return null;
  const date = new Date();
  date.setHours(Number(hours), Number(minutes), 0, 0);
  return date;
}
