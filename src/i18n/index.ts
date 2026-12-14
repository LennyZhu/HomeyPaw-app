import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import zhHK from './locales/zh-HK.json';

export const supportedLanguages = ['zh-HK', 'en'] as const;
export type SupportedLanguage = (typeof supportedLanguages)[number];

export type LanguagePreference = SupportedLanguage | 'system';

// profiles.locale only accepts concrete languages. Remember the choice of
// automatic vs fixed language per account on this device.
const preferences = new Map<string, LanguagePreference>();
const languageKey = (id: string) => 'homeypaw-language-v1:' + id;

export function getLanguagePreference(userId: string) {
  const cached = preferences.get(userId);
  if (cached) return cached;
  try {
    const value = globalThis.localStorage?.getItem(languageKey(userId));
    if (value && (value === 'system' || isSupportedLanguage(value))) {
      preferences.set(userId, value);
      return value;
    }
  } catch {
    // Device storage may be unavailable.
  }
  return undefined;
}

export function saveLanguagePreference(
  userId: string,
  value: LanguagePreference,
) {
  preferences.set(userId, value);
  try {
    globalThis.localStorage?.setItem(languageKey(userId), value);
  } catch {
    // Keep the choice for the current session.
  }
}

export function resolveLanguage(preference: LanguagePreference = 'system') {
  return preference === 'system' ? getDeviceLanguage() : preference;
}

const resources = {
  'zh-HK': { translation: zhHK },
  en: { translation: en },
} as const;

const i18n = createInstance();

void i18n.use(initReactI18next).init({
  resources,
  lng: getDeviceLanguage(),
  fallbackLng: 'en',
  supportedLngs: supportedLanguages,
  interpolation: {
    escapeValue: false,
  },
});

export function getDeviceLanguage(): SupportedLanguage {
  const locale = getLocales()[0];
  return locale?.languageCode?.toLowerCase() === 'zh' ? 'zh-HK' : 'en';
}

export function isSupportedLanguage(value: string): value is SupportedLanguage {
  return supportedLanguages.includes(value as SupportedLanguage);
}

export default i18n;
