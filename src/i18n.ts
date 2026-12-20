import enDict from "./locales/en.json";
import frDict from "./locales/fr.json";

export type SupportedLang = "en" | "fr";

const dictionaries: Record<SupportedLang, Record<string, string>> = {
  en: enDict,
  fr: frDict,
};

let currentLang: SupportedLang = (typeof window !== "undefined" ? (localStorage.getItem("language") as SupportedLang) || (localStorage.getItem("uiLang") as SupportedLang) : null) || "en";

export function setGlobalLanguage(lang: SupportedLang) {
  currentLang = lang;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("language", lang);
      localStorage.setItem("uiLang", lang);
    } catch {}
  }
}

export function getGlobalLanguage(): SupportedLang {
  return currentLang;
}

export function t(key: string, lang?: SupportedLang): string {
  const l = lang || currentLang;
  return dictionaries[l]?.[key] || dictionaries["en"]?.[key] || key;
}
