import React, { useRef } from "react";
import useStoredState from "../lib/useStoredState";
import { DEFAULT_THEME, THEMES, THEME_KEY, normalizeTheme } from "../lib/theme";
import { getTextColor } from "../lib/tags";
import { Card } from "./ui";

// Extra theme-matched tokens for the mini scoreboard preview (mirrors index.css)
const PREVIEW_META = {
  midnight: { live: "#ff4d3d", onLive: "#0d1116", rule: "#2c3641", keyA: "#22c55e", keyB: "#3b82f6" },
  pitch: { live: "#ff5a4e", onLive: "#08140e", rule: "#1f3a2b", keyA: "#22c55e", keyB: "#3b82f6" },
  neon: { live: "#ff7a3d", onLive: "#12081f", rule: "#3a215c", keyA: "#22c55e", keyB: "#3b82f6" },
  daylight: { live: "#be1e14", onLive: "#ffffff", rule: "#d3cfc4", keyA: "#22c55e", keyB: "#3b82f6" },
};

// Each card draws a mini scoreboard in its own theme's colors so all four can be compared side by side
const ThemePicker = () => {
  const [theme, setTheme] = useStoredState(THEME_KEY, DEFAULT_THEME, normalizeTheme);
  const refs = useRef([]);

  const handleKeyDown = (e, idx) => {
    let next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % THEMES.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + THEMES.length) % THEMES.length;
    if (next === null) return;
    e.preventDefault();
    setTheme(THEMES[next].id);
    refs.current[next]?.focus();
  };

  return (
    <Card title="Appearance" description="Choose a theme for this device. You can also toggle Daylight from the Match bar.">
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        {THEMES.map((t, idx) => {
          const selected = t.id === theme;
          const meta = PREVIEW_META[t.id] || PREVIEW_META.midnight;
          const keyAColor = getTextColor(meta.keyA);
          const keyBColor = getTextColor(meta.keyB);
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTheme(t.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`text-left rounded p-2 bg-ink-900 border transition ${
                selected
                  ? "border-accent-text outline outline-2 outline-accent-text"
                  : "border-ink-600 hover:border-fg/50"
              }`}
            >
              <div
                aria-hidden="true"
                className="rounded overflow-hidden border"
                style={{ background: t.preview.bg, borderColor: meta.rule }}
              >
                <div className="h-[2px] w-full" style={{ background: meta.live }} />
                <div
                  className="px-2 py-1.5 flex items-center justify-between gap-1 border-b"
                  style={{ borderColor: meta.rule }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="px-1 py-0.5 rounded-[2px] font-display font-bold text-[8px] leading-none uppercase tracking-[0.08em] shrink-0"
                      style={{ background: meta.live, color: meta.onLive }}
                    >
                      LIVE
                    </span>
                    <span
                      className="font-display font-bold text-xl leading-none tracking-[-0.01em] tabular-nums"
                      style={{ color: t.preview.text }}
                    >
                      32:14
                    </span>
                  </div>
                  <span
                    className="w-4 h-4 rounded-[2px] shrink-0"
                    style={{ background: t.preview.accent }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1 p-1.5">
                  <div
                    className="h-6 rounded-[3px] px-1 pb-0.5 flex items-end"
                    style={{
                      background: meta.keyA,
                      color: keyAColor,
                      boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.14)",
                    }}
                  >
                    <span className="font-display font-bold text-[9px] leading-none uppercase tracking-[0.04em]">
                      GOAL
                    </span>
                  </div>
                  <div
                    className="h-6 rounded-[3px] px-1 pb-0.5 flex items-end"
                    style={{
                      background: meta.keyB,
                      color: keyBColor,
                      boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.14)",
                    }}
                  >
                    <span className="font-display font-bold text-[9px] leading-none uppercase tracking-[0.04em]">
                      SHOT
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="font-display font-bold text-base uppercase tracking-[0.04em] text-fg leading-tight truncate">
                  {t.name}
                </span>
                {selected && (
                  <span className="shrink-0 px-1.5 py-0.5 rounded-sm bg-accent-text text-ink-900 font-display font-bold text-[10px] uppercase tracking-[0.08em] leading-none">
                    Active
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-ink-400 leading-snug line-clamp-2">
                {t.description}
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
};

export default ThemePicker;
