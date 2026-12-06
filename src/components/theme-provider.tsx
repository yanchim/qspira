import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

import { desktop } from "@/lib/desktop";

export type Theme = "system" | "light" | "dark";

const storageKey = "qspira-theme";
const ThemeContext = createContext<{
  theme: Theme;
  setTheme: (theme: Theme) => void;
} | null>(null);

function storedTheme(): Theme {
  try {
    const value = window.localStorage.getItem(storageKey);
    if (value === "light" || value === "dark") return value;
  } catch {
    // Storage may be unavailable in a restricted webview.
  }
  return "system";
}

function syncTitleBarColors() {
  const setTitleBarColors = desktop?.setTitleBarColors;
  if (!setTitleBarColors) return;

  const colors = getComputedStyle(document.documentElement);
  // Electron's native window overlay expects sRGB rather than the CSS theme's OKLCH.
  const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  if (!context) return;
  context.globalCompositeOperation = "copy";

  const readColor = (name: string) => {
    context.fillStyle = colors.getPropertyValue(name).trim();
    context.fillRect(0, 0, 1, 1);
    const channels = context.getImageData(0, 0, 1, 1).data.subarray(0, 3);
    return `#${Array.from(channels, (value) => value.toString(16).padStart(2, "0")).join("")}`;
  };

  void setTitleBarColors(readColor("--card"), readColor("--card-foreground")).catch((error) => {
    console.warn("Could not update the title bar colors:", error);
  });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(storedTheme);

  useLayoutEffect(() => {
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
    const forcedColors = window.matchMedia("(forced-colors: active)");
    const applyTheme = () => {
      document.documentElement.classList.toggle(
        "dark",
        theme === "dark" || (theme === "system" && systemTheme.matches),
      );
      syncTitleBarColors();
    };
    applyTheme();
    systemTheme.addEventListener("change", applyTheme);
    forcedColors.addEventListener("change", syncTitleBarColors);
    return () => {
      systemTheme.removeEventListener("change", applyTheme);
      forcedColors.removeEventListener("change", syncTitleBarColors);
    };
  }, [theme]);

  function setTheme(next: Theme) {
    try {
      window.localStorage.setItem(storageKey, next);
    } catch {
      // The current session can still switch themes without storage.
    }
    setThemeState(next);
  }

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
