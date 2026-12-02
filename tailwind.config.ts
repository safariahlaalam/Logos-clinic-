import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-ibm-arabic)",
          "var(--font-inter)",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        arabic: ["var(--font-ibm-arabic)", "system-ui", "sans-serif"],
        latin: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      colors: {
        clinic: {
          canvas: "var(--surface-canvas)",
          card: "var(--surface-card)",
          subtle: "var(--surface-subtle)",
          elevated: "var(--surface-elevated)",
          border: "var(--border-hairline)",
          primary: "var(--specialty-accent)",
          mint: "var(--clinic-mint)",
          ink: "var(--ink-primary)",
          muted: "var(--ink-secondary)",
          subtleInk: "var(--ink-muted)",
          danger: "#DC2626",
          dangerSoft: "var(--alert-danger-soft)",
          warning: "#D97706",
          success: "#059669",
        },
      },
      borderRadius: {
        card: "1.125rem",
        input: "0.75rem",
      },
      boxShadow: {
        clinical:
          "0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 14px -4px rgba(15, 23, 42, 0.05)",
        "clinical-lg":
          "0 8px 30px -8px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04)",
        "copilot-orb":
          "0 10px 28px -6px rgba(15, 118, 110, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.18) inset",
        "copilot-danger":
          "0 10px 28px -6px rgba(220, 38, 38, 0.5), 0 0 0 2px rgba(254, 202, 202, 0.55)",
      },
      keyframes: {
        copilotBreathe: {
          "0%, 100%": { transform: "translateY(0px) scale(1)" },
          "50%": { transform: "translateY(-3px) scale(1.035)" },
        },
        copilotAlertPulse: {
          "0%, 100%": {
            boxShadow: "0 0 0 0 rgba(220, 38, 38, 0.52)",
          },
          "50%": {
            boxShadow: "0 0 0 12px rgba(220, 38, 38, 0)",
          },
        },
        fadeSlideUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "copilot-breathe": "copilotBreathe 3.4s ease-in-out infinite",
        "copilot-danger-pulse": "copilotAlertPulse 1.6s ease-in-out infinite",
        "fade-slide-up": "fadeSlideUp 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards",
      },
    },
  },
  plugins: [],
};

export default config;
