import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LocalizedLabel, SupportedLanguage } from '../types';
import { resources } from './translations';

const LANG_STORAGE_KEY = 'aquaprice:language';

i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export async function loadSavedLanguage(): Promise<SupportedLanguage> {
  try {
    const saved = await AsyncStorage.getItem(LANG_STORAGE_KEY);
    if (saved && saved in resources) {
      await i18n.changeLanguage(saved);
      return saved as SupportedLanguage;
    }
  } catch {
    // Ignore storage read failure
  }
  return 'en';
}

export async function setAppLanguage(lang: SupportedLanguage): Promise<void> {
  await i18n.changeLanguage(lang);
  try {
    await AsyncStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write failure
  }
}

export function getLocalizedText(label: LocalizedLabel | undefined, lang: SupportedLanguage): string {
  if (!label) return '';
  return label[lang] || label.en || '';
}

export default i18n;
