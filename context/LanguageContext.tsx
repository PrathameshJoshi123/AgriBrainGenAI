import React, { createContext, useCallback, useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguageCode, languages } from "../i18n";

interface LanguageContextType {
  currentLanguage: LanguageCode;
  currentLabel: string;
  toggleLanguage: () => void;
  setLanguage: (code: LanguageCode) => void;
}

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined
);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const [currentLanguage, setCurrentLanguage] = useState<LanguageCode>(
    (i18n.language as LanguageCode) || "mr"
  );

  const getCurrentLabel = useCallback(() => {
    const lang = languages.find((l) => l.code === currentLanguage);
    return lang?.label || "MAR";
  }, [currentLanguage]);

  const toggleLanguage = useCallback(() => {
    const currentIndex = languages.findIndex((l) => l.code === currentLanguage);
    const nextIndex = (currentIndex + 1) % languages.length;
    const nextLang = languages[nextIndex].code;

    setCurrentLanguage(nextLang);
    i18n.changeLanguage(nextLang);
  }, [currentLanguage, i18n]);

  const setLanguage = useCallback(
    (code: LanguageCode) => {
      setCurrentLanguage(code);
      i18n.changeLanguage(code);
    },
    [i18n]
  );

  return (
    <LanguageContext.Provider
      value={{
        currentLanguage,
        currentLabel: getCurrentLabel(),
        toggleLanguage,
        setLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
