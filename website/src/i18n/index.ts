import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LocalizedLabel, SupportedLanguage } from '../types';
import { resources } from './translations';

const LANG_STORAGE_KEY = 'aquaprice:language';

const savedLang = (() => {
  try {
    const val = localStorage.getItem(LANG_STORAGE_KEY);
    return val && val in resources ? (val as SupportedLanguage) : 'en';
  } catch {
    return 'en';
  }
})();

i18n.use(initReactI18next).init({
  resources,
  lng: savedLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export function getInitialLanguage(): SupportedLanguage {
  return savedLang;
}

export async function setAppLanguage(lang: SupportedLanguage): Promise<void> {
  await i18n.changeLanguage(lang);
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write failure
  }
}

export function getLocalizedText(label: LocalizedLabel | undefined, lang: SupportedLanguage): string {
  if (!label) return '';
  return label[lang] || label.en || '';
}

export default i18n;
