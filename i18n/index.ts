import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import hi from "./locales/hi.json";
import mr from "./locales/mr.json";

export const languages = [
  { code: "mr", label: "MAR", name: "मराठी" },
  { code: "en", label: "ENG", name: "English" },
  { code: "hi", label: "HIN", name: "हिंदी" },
] as const;

export type LanguageCode = (typeof languages)[number]["code"];

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
    mr: { translation: mr },
  },
  lng: "mr", // Default language is Marathi
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
  compatibilityJSON: "v4",
});

export default i18n;
