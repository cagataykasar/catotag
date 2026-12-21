// tailwind.config.js
const themeColor = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],
  theme: {
    extend: {
      // Theme colors come from CSS variables (see index.css), stored as "R G B"
      // so opacity modifiers such as bg-ink-900/95 keep working
      colors: {
        ink: {
          950: themeColor("ink-950"),
          900: themeColor("ink-900"),
          800: themeColor("ink-800"),
          700: themeColor("ink-700"),
          600: themeColor("ink-600"),
          400: themeColor("ink-400"),
          200: themeColor("ink-200"),
        },
        fg: themeColor("fg"),
        accent: themeColor("accent"),
        "accent-text": themeColor("accent-text"),
        "on-accent": themeColor("on-accent"),
        live: themeColor("live"),
        paused: themeColor("paused"),
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        // Scoreboard / broadcast voice: clock, tag keys, section heads
        display: ['"Barlow Condensed"', '"Arial Narrow"', "sans-serif"],
      },
      keyframes: {
        flash: {
          "0%": { boxShadow: "inset 0 0 0 5px currentColor", opacity: "0.95" },
          "100%": { boxShadow: "inset 0 0 0 0 transparent", opacity: "0" },
        },
        "sheet-in": {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
        "toast-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        flash: "flash 0.28s cubic-bezier(0.16, 1, 0.3, 1)",
        "sheet-in": "sheet-in 0.22s cubic-bezier(0.16, 1, 0.3, 1)",
        "toast-in": "toast-in 0.16s cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
}
