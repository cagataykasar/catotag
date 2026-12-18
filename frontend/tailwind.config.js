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
        accent: themeColor("accent"),
        live: themeColor("live"),
      },
      keyframes: {
        flash: {
          "0%": { boxShadow: "0 0 0 0 rgba(255,255,255,0.85)" },
          "100%": { boxShadow: "0 0 0 16px rgba(255,255,255,0)" },
        },
        "toast-in": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        flash: "flash 0.45s ease-out",
        "toast-in": "toast-in 0.15s ease-out",
      },
    },
  },
  plugins: [],
}
