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
    description: "Floodlit scoreboard: deep slate, yellow actions",
    themeColor: "#0d1116",
    preview: { bg: "#0d1116", surface: "#1e262f", accent: "#ffd449", text: "#f7f9fb" },
  },
  {
    id: "pitch",
    name: "Pitch",
    description: "Night match green with a butter-yellow accent",
    themeColor: "#08140e",
    preview: { bg: "#08140e", surface: "#15291e", accent: "#f2d25c", text: "#f3faf5" },
  },
  {
    id: "neon",
    name: "Neon Sunset",
    description: "Synthwave night with a sunset glow",
    themeColor: "#12081f",
    preview: {
      bg: "radial-gradient(120% 70% at 50% 0%, rgba(255,122,61,.5), rgba(255,61,154,.22) 45%, transparent 75%), #1e0c3a",
      surface: "#281643",
      accent: "#ff4fa3",
      text: "#fff5fb",
    },
  },
  {
    id: "daylight",
    name: "Daylight",
    description: "Light, high contrast for sun glare",
    themeColor: "#f2f0ea",
    preview: { bg: "#f2f0ea", surface: "#ffffff", accent: "#ffc61a", text: "#111111" },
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
