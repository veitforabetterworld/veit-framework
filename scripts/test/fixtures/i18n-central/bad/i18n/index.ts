import { createVeitI18n } from '@veit/react-i18n';
import { de } from './de';
import { en } from './en';

export const { I18nProvider, useI18n } = createVeitI18n({
  catalogs: { de, en },
});
