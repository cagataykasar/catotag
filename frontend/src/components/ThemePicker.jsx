import React from "react";
import useStoredState from "../lib/useStoredState";
import { DEFAULT_THEME, THEMES, THEME_KEY, normalizeTheme } from "../lib/theme";
import { Card } from "./ui";

// Each card is drawn in its own theme's colors, so all three can be compared side by side
const ThemePicker = () => {
  const [theme, setTheme] = useStoredState(THEME_KEY, DEFAULT_THEME, normalizeTheme);

  return (
    <Card title="Appearance" description="Choose a theme for this device.">
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2 sm:gap-3">
        {THEMES.map((t) => {
          const selected = t.id === theme;
          return (
            <button
              key={t.id}
              role="radio"
              aria-checked={selected}
              onClick={() => setTheme(t.id)}
              className={`text-left rounded-xl p-1.5 sm:p-2 border transition ${
                selected ? "border-accent ring-2 ring-accent/40" : "border-ink-700 hover:border-ink-600"
              }`}
            >
              <div className="h-20 sm:h-24 rounded-lg p-2 flex flex-col justify-between" style={{ background: t.preview.bg }}>
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-7 rounded-full" style={{ background: t.preview.text }} />
                  <span className="h-1.5 w-4 rounded-full" style={{ background: t.preview.accent }} />
                </div>
                <div className="flex gap-1.5">
                  <span className="h-6 flex-1 rounded-md" style={{ background: t.preview.surface }} />
                  <span className="h-6 w-8 rounded-md" style={{ background: t.preview.accent }} />
                </div>
              </div>
              <div className="mt-2 px-0.5 text-sm font-bold leading-tight">{t.name}</div>
              <div className="hidden sm:block px-0.5 text-xs text-ink-400 leading-snug">{t.description}</div>
            </button>
          );
        })}
      </div>
    </Card>
  );
};

export default ThemePicker;
