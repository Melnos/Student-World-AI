import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { LanguageProvider } from "./LanguageContext";

// Initialize theme before React renders to avoid a flash of incorrect theme
(function initializeTheme() {
  try {
    const storedTheme = localStorage.getItem("theme");
    if (storedTheme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.setAttribute("data-theme", "dark");
    } else if (storedTheme === "light") {
      document.documentElement.classList.remove("dark");
      document.documentElement.removeAttribute("data-theme");
    }
  } catch (e) {
    // localStorage not available, ignore
  }
})();

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Élément racine React introuvable.");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>,
);
