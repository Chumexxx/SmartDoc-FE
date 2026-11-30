import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import { pcm, yo, ha, ig } from './nigerian';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'pcm', label: 'Pidgin' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ha', label: 'Hausa' },
  { code: 'ig', label: 'Igbo' },
] as const;

const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('sd_lang') : null;

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, pcm: { translation: pcm }, yo: { translation: yo }, ha: { translation: ha }, ig: { translation: ig } },
  lng: saved ?? 'en',
  fallbackLng: 'en', // untranslated keys (mostly clinician/admin screens) fall back to English
  interpolation: { escapeValue: false }, // React already escapes
});

export function setLanguage(code: string) {
  void i18n.changeLanguage(code);
  localStorage.setItem('sd_lang', code); // a UI preference only — no personal data
  document.documentElement.lang = code === 'pcm' ? 'en-NG' : code;
}

export default i18n;
