export {
  VEIT_DEFAULT_LOCALES,
  VEIT_LOCALE_SESSION_KEY,
  VEIT_LOCALE_STORAGE_KEY,
  browserVeitLocale,
  fillPlaceholders,
  getActiveLocale,
  matchVeitLocale,
  nextVeitLocale,
  normalizeVeitLocaleTag,
  type VeitLocale,
} from './core.js';
export { veitI18nTexts, veitI18nTextsFor, type VeitI18nTexts } from './texts.js';
export { veitErrorDetail, veitErrorText, type VeitErrorCatalog } from './errors.js';
export { VeitLocaleProvider, useVeitLocale, type VeitLocaleApi, type VeitLocaleProviderProps } from './VeitLocaleProvider.js';
export { VeitLocaleSwitch, type VeitLocaleSwitchProps } from './VeitLocaleSwitch.js';
export { createVeitI18n, type VeitI18nApi, type VeitI18nErrorTable, type VeitI18nOptions } from './createVeitI18n.js';
