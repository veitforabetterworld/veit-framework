import { createVeitI18n, flattenVeitCatalog } from '@veit/react-i18n';
import extra from '../../locales/de.json';
import { de } from './de';
import { en } from './en';

export const app = 'demo';
export const extraFlat = flattenVeitCatalog(extra);
export const { I18nProvider, useI18n, tr } = createVeitI18n({ app, catalogs: { de, en }, legacyStorageKeys: ['demo-locale'] });
