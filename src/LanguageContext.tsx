import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { setGlobalLanguage } from "./i18n";

export type Language = "en" | "fr";
const isLanguage = (value: string | null): value is Language => value === "en" || value === "fr";

// Optional Firestore sync callback - passed when Auth is connected
type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  // Firestore sync function (optional, provided when Auth is connected)
  syncLanguageToFirestore?: ((language: Language) => void) | undefined;
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const useLanguage = (): LanguageContextValue => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
};

export const LanguageProvider = ({ children, onSyncLanguageToFirestore }: { children: ReactNode; onSyncLanguageToFirestore?: (language: Language) => void }) => {
  // Check localStorage first, then default to "en"
  const [language, setLanguage] = useState<Language>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("language");
        if (isLanguage(stored)) return stored;
        const uiLang = localStorage.getItem("uiLang");
        if (uiLang === "en" || uiLang === "fr") return uiLang;
      } catch {
        return "en";
      }
    }
    return "en";
  });
  const changeLanguage = (nextLanguage: Language) => {
    setGlobalLanguage(nextLanguage);
    setLanguage(nextLanguage);
  };

  // Save language preference to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("language", language);
    } catch {}
    setGlobalLanguage(language);
    // Sync to Firestore if callback provided
    if (onSyncLanguageToFirestore) {
      onSyncLanguageToFirestore(language);
    }
  }, [language, onSyncLanguageToFirestore]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language;
    }
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage: changeLanguage, syncLanguageToFirestore: onSyncLanguageToFirestore }}>
      {children}
    </LanguageContext.Provider>
  );
};