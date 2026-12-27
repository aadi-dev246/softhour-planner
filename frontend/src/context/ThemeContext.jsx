import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const THEME_STORAGE_KEY = "softhour_theme";
const REDUCED_MOTION_STORAGE_KEY = "softhour_reduced_motion";

const ThemeContext = createContext(null);

function getInitialTheme() {
  if (typeof document !== "undefined") {
    const attrTheme = document.documentElement.getAttribute("data-theme");
    if (attrTheme === "light" || attrTheme === "dark") {
      return attrTheme;
    }
  }
  if (typeof window !== "undefined") {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      return stored;
    }
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  }
  return "light";
}

function getInitialReducedMotion() {
  if (typeof window === "undefined") return false;
  const stored = window.localStorage.getItem(REDUCED_MOTION_STORAGE_KEY);
  if (stored === "true" || stored === "false") {
    return stored === "true";
  }
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);
  const [reducedMotion, setReducedMotionState] = useState(getInitialReducedMotion);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, String(reducedMotion));
    } catch {
      // Ignore storage quota errors
    }
  }, [reducedMotion]);

  const setTheme = useCallback((nextTheme) => {
    if (nextTheme === "light" || nextTheme === "dark") {
      setThemeState(nextTheme);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const setReducedMotion = useCallback((next) => {
    setReducedMotionState(Boolean(next));
  }, []);

  const value = useMemo(
    () => ({
      theme,
      themeLabel: theme === "dark" ? "Twilight Plum" : "Cozy Meadow",
      isDark: theme === "dark",
      reducedMotion,
      setTheme,
      toggleTheme,
      setReducedMotion,
    }),
    [theme, reducedMotion, setTheme, toggleTheme, setReducedMotion]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
