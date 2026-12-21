import { createContext, useContext, useState, useEffect, type ReactNode } from "react";

export type Language = "en" | "fr" | "es" | "de";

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
      const stored = localStorage.getItem("language");
      return (stored as Language) ?? "en";
    }
    return "en";
  });

  // Save language preference to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("language", language);
    } catch (e) {
      // localStorage not available, ignore
    }
    // Sync to Firestore if callback provided
    if (onSyncLanguageToFirestore) {
      onSyncLanguageToFirestore(language);
    }
  }, [language, onSyncLanguageToFirestore]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, syncLanguageToFirestore: onSyncLanguageToFirestore }}>
      {children}
    </LanguageContext.Provider>
  );
};