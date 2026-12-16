import { de } from '../i18n/de';

export function t(messages: Record<string, string>, key: string): string {
  const value = messages[key];
  return value ?? key;
}

export const label = (key: string) => de[key as 'hello'] || key;
export const dict = (messages: Record<string, string>, key: string) => messages[key] || key;
export const viaT = (tr: (k: string) => string, key: string) => tr(key) ?? key;
export const lazy = () => import('../i18n/en');
export const google = 'https://translate.googleapis.com/translate_a/single';
// Begründete Ausnahme:
export const allowed = (messages: Record<string, string>, key: string) => messages[key] ?? key; // i18n-central-ignore: Test der Ausnahme
