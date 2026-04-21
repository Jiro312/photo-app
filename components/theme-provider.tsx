"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Theme = "default" | "perimetron";

const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({
  theme: "default",
  toggle: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("default");

  useEffect(() => {
    const saved = localStorage.getItem("site-theme") as Theme | null;
    if (saved === "perimetron") setTheme("perimetron");
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "perimetron") {
      root.setAttribute("data-theme", "perimetron");
    } else {
      root.removeAttribute("data-theme");
    }
    localStorage.setItem("site-theme", theme);
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "default" ? "perimetron" : "default"));

  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
