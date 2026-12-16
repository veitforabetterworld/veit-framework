export {
  VEIT_BUNDLED_LOCALES,
  VEIT_DEFAULT_LOCALES,
  VEIT_LOCALES,
  VEIT_LOCALE_NAMES,
  VEIT_LOCALE_SESSION_KEY,
  VEIT_LOCALE_STORAGE_KEY,
  browserVeitLocale,
  fillPlaceholders,
  getActiveLocale,
  isVeitBundledLocale,
  matchVeitLocale,
  nextVeitLocale,
  normalizeVeitLocaleTag,
  veitBaseLocale,
  type VeitLocale,
} from './core.js';
export { veitI18nTexts, veitI18nTextsFor, type VeitI18nTexts } from './texts.js';
export { veitErrorDetail, veitErrorText, type VeitErrorCatalog } from './errors.js';
export { VeitLocaleProvider, useVeitLocale, type VeitLocaleApi, type VeitLocaleProviderProps } from './VeitLocaleProvider.js';
export { VeitLocaleSwitch, type VeitLocaleSwitchProps } from './VeitLocaleSwitch.js';
export { createVeitI18n, type VeitI18nApi, type VeitI18nErrorTable, type VeitI18nOptions } from './createVeitI18n.js';
export { flattenVeitCatalog, type VeitNestedCatalog } from './flatten.js';
export {
  VEIT_I18N_LOAD_TIMEOUT_MS,
  VEIT_I18N_SERVICE_URL,
  veitI18nCacheKey,
  type VeitI18nLoadState,
  type VeitI18nMessages,
} from './remote.js';
