import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { detectLanguage, type Language } from './detect';
import { NAMESPACES, resources } from './resources';

export function initI18n(language?: Language) {
  const lng = language ?? detectLanguage(navigator.languages ?? [navigator.language]);
  void i18n.use(initReactI18next).init({
    resources,
    lng,
    fallbackLng: 'en',
    ns: [...NAMESPACES],
    defaultNS: 'common',
    interpolation: { escapeValue: false }, // React already escapes
    returnNull: false,
  });
  document.documentElement.lang = lng;
  i18n.on('languageChanged', (l) => { document.documentElement.lang = l; });
  return i18n;
}

export { i18n };
