import React from "react";

// Design system "Touchline": flat ruled sections, 4px control radius, Barlow Condensed for
// broadcast-style heads and keys, IBM Plex Sans for everything you read or type.

export const inputClass =
  "w-full h-11 px-3 rounded bg-ink-900 border border-ink-600 text-fg placeholder-ink-400 " +
  "focus:outline-none focus:border-accent-text focus:ring-1 focus:ring-accent-text";

// Uppercase section head, like a broadcast lower third
export const sectionTitleClass = "font-display font-semibold text-[13px] uppercase tracking-[0.14em] text-ink-400";

// A flat section separated by a rule instead of a boxed card (name kept for existing callers)
export const Card = ({ title, description, aside, children }) => (
  <section className="space-y-4 pt-4 border-t border-ink-700 first:border-t-0 first:pt-0">
    {(title || aside) && (
      <div className="flex items-start justify-between gap-3">
        <div>
          {title && <h2 className={sectionTitleClass}>{title}</h2>}
          {description && <p className="text-sm text-ink-400 mt-1 max-w-prose">{description}</p>}
        </div>
        {aside}
      </div>
    )}
    {children}
  </section>
);

// Page heading in the display face
export const PageTitle = ({ children }) => (
  <h1 className="font-display font-bold text-3xl uppercase tracking-[0.04em] leading-none">{children}</h1>
);

export const buttonClass = {
  // Solid accent: the one primary action of a screen
  primary:
    "h-12 px-5 inline-flex items-center justify-center gap-2 rounded bg-accent text-on-accent font-display font-bold text-lg uppercase tracking-[0.06em] hover:brightness-105 active:brightness-95 disabled:opacity-40 transition",
  // Outlined: secondary actions
  secondary:
    "h-11 px-4 inline-flex items-center justify-center gap-2 rounded border border-ink-600 text-ink-200 font-semibold hover:bg-ink-800 disabled:opacity-40 transition",
  // Text only: tertiary actions
  ghost: "h-10 px-3 inline-flex items-center gap-2 rounded text-sm font-semibold text-accent-text hover:bg-ink-800 transition",
};

// Compact labelled control used for group / before / after settings
export const MiniField = ({ label, children }) => (
  <label className="flex items-center gap-1.5 min-h-[44px] pl-2.5 pr-1.5 rounded border border-ink-600 text-xs font-medium text-ink-400">
    {label}
    {children}
  </label>
);

export const miniInputClass =
  "w-12 h-9 rounded-sm bg-ink-800 text-fg text-sm text-center tabular-nums placeholder-ink-400 " +
  "focus:outline-none focus:ring-1 focus:ring-accent-text";

export const Logo = ({ className = "" }) => (
  <span className={`font-display font-bold uppercase tracking-[0.04em] ${className}`}>
    cato<span className="text-accent-text theme-glow">tag</span>
  </span>
);
