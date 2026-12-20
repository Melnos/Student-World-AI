import { createContext, useContext, useState, useEffect, type ReactNode } from "react";

export type Theme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  syncThemeToFirestore?: ((theme: Theme) => void) | undefined;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};

export const ThemeProvider = ({ children, onSyncThemeToFirestore }: { children: ReactNode; onSyncThemeToFirestore?: (theme: Theme) => void }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("theme");
      if (stored === "dark" || stored === "sombre") return "dark";
      if (stored === "light" || stored === "clair") return "light";
    }
    return "light";
  });

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("theme", newTheme);
        localStorage.setItem("theme-pref", newTheme === "dark" ? "sombre" : "clair");
        const html = document.documentElement;
        if (newTheme === "dark") {
          html.classList.add("dark", "theme-dark");
          html.setAttribute("data-theme", "dark");
        } else {
          html.classList.remove("dark", "theme-dark");
          html.removeAttribute("data-theme");
        }
      } catch {}
    }
    if (onSyncThemeToFirestore) {
      onSyncThemeToFirestore(newTheme);
    }
  };

  useEffect(() => {
    const html = document.documentElement;
    if (theme === "dark") {
      html.classList.add("dark", "theme-dark");
      html.setAttribute("data-theme", "dark");
    } else {
      html.classList.remove("dark", "theme-dark");
      html.removeAttribute("data-theme");
    }
    try {
      localStorage.setItem("theme", theme);
    } catch {}
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, syncThemeToFirestore: onSyncThemeToFirestore }}>
      {children}
    </ThemeContext.Provider>
  );
};
