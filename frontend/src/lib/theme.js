import { useEffect } from "react";
import useStoredState, { readStored } from "./useStoredState";

// Device preference (not synced to the account): the colors live in index.css under [data-theme]
export const THEME_KEY = "catotag.theme";
export const DEFAULT_THEME = "midnight";

// `preview` uses literal colors so each card shows its own theme, whatever theme is active
export const THEMES = [
  {
    id: "midnight",
    name: "Midnight",
    description: "Scoreboard dark with a lime accent",
    themeColor: "#07090d",
    preview: { bg: "#07090d", surface: "#161c25", accent: "#c6f432", text: "#f4f6fa" },
  },
  {
    id: "pitch",
    name: "Pitch",
    description: "Night match green with a yellow accent",
    themeColor: "#06140e",
    preview: {
      bg: "repeating-linear-gradient(180deg, #0b1d15 0 12px, #06140e 12px 24px)",
      surface: "#0f2a1e",
      accent: "#facc15",
      text: "#f4faf6",
    },
  },
  {
    id: "neon",
    name: "Neon Sunset",
    description: "Synthwave night with a sunset glow",
    themeColor: "#10081c",
    preview: {
      bg: "radial-gradient(120% 70% at 50% 0%, rgba(255,122,61,.55), rgba(255,61,154,.25) 45%, transparent 75%), #1e0c3a",
      surface: "#271440",
      accent: "#ff3d9a",
      text: "#fff5fb",
    },
  },
];

export const normalizeTheme = (id) => (THEMES.some((t) => t.id === id) ? id : DEFAULT_THEME);

export const applyTheme = (id) => {
  const theme = THEMES.find((t) => t.id === id) || THEMES[0];
  document.documentElement.dataset.theme = theme.id;
  // Browser UI color (address bar on Android, status bar of the installed app)
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.themeColor);
};

// Before the first render, so the page never flashes the default theme
export const applyStoredTheme = () => applyTheme(normalizeTheme(readStored(THEME_KEY, DEFAULT_THEME)));

export default function useTheme() {
  const [theme, setTheme] = useStoredState(THEME_KEY, DEFAULT_THEME, normalizeTheme);
  useEffect(() => applyTheme(theme), [theme]);
  return [theme, setTheme];
}
