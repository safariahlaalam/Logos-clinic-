import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  // Resolve globs relative to this file, not the process working directory,
  // so styles are generated no matter where the server is started from.
  content: {
    relative: true,
    files: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  },
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'var(--font-ibm-arabic)',
          'var(--font-cairo)',
          'var(--font-tajawal)',
          'var(--font-inter)',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        arabic: [
          'var(--font-ibm-arabic)',
          'var(--font-cairo)',
          'var(--font-tajawal)',
          'system-ui',
          'sans-serif',
        ],
        cairo: ['var(--font-cairo)', 'var(--font-ibm-arabic)', 'sans-serif'],
        tajawal: ['var(--font-tajawal)', 'var(--font-ibm-arabic)', 'sans-serif'],
        latin: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: 'var(--clinic-accent)',
        canvas: 'var(--clinic-bg)',
        surface: 'var(--clinic-card)',
        ink: 'var(--clinic-ink)',
        'ink-muted': 'var(--clinic-secondary)',
        border: 'var(--clinic-border)',
        clinic: {
          bg: 'var(--clinic-bg)',
          canvas: 'var(--clinic-bg)',
          card: 'var(--clinic-card)',
          subtle: 'var(--clinic-subtle)',
          elevated: 'var(--clinic-elevated)',
          border: 'var(--clinic-border)',
          accent: 'var(--clinic-accent)',
          accentHover: 'var(--clinic-accent-hover)',
          accentSoft: 'var(--clinic-accent-soft)',
          primary: 'var(--clinic-accent)',
          primarySoft: 'var(--clinic-accent-soft)',
          mint: 'var(--clinic-mint)',
          sage: 'var(--clinic-sage)',
          ink: 'var(--clinic-ink)',
          secondary: 'var(--clinic-secondary)',
          muted: 'var(--clinic-muted)',
          subtleInk: 'var(--clinic-muted)',
          info: 'var(--alert-info)',
          infoSoft: 'var(--alert-info-soft)',
          warning: 'var(--alert-warning)',
          warningSoft: 'var(--alert-warning-soft)',
          highRisk: 'var(--alert-high)',
          highRiskSoft: 'var(--alert-high-soft)',
          danger: 'var(--alert-critical)',
          critical: 'var(--alert-critical)',
          dangerSoft: 'var(--alert-danger-soft)',
          success: 'var(--alert-success)',
          successSoft: 'var(--alert-success-soft)',
        },
      },
      borderRadius: {
        card: '1rem',
        input: '0.625rem',
      },
      boxShadow: {
        clinical:
          '0 1px 2px rgba(15, 23, 42, 0.03), 0 2px 8px -2px rgba(15, 23, 42, 0.04)',
        'clinical-lg':
          '0 8px 24px -8px rgba(15, 23, 42, 0.10), 0 2px 6px rgba(15, 23, 42, 0.04)',
        'copilot-orb':
          '0 8px 24px -6px rgba(15, 118, 110, 0.34), 0 0 0 1px rgba(255, 255, 255, 0.16) inset',
        'copilot-danger':
          '0 8px 24px -6px rgba(180, 35, 24, 0.44), 0 0 0 2px rgba(254, 202, 202, 0.5)',
      },
      transitionDuration: {
        clinical: '180ms',
      },
      keyframes: {
        copilotBreathe: {
          '0%, 100%': { transform: 'translateY(0px) scale(1)' },
          '50%': { transform: 'translateY(-3px) scale(1.03)' },
        },
        copilotAlertPulse: {
          '0%, 100%': {
            boxShadow: '0 0 0 0 rgba(180, 35, 24, 0.45)',
          },
          '50%': {
            boxShadow: '0 0 0 12px rgba(180, 35, 24, 0)',
          },
        },
        copilotWave: {
          '0%, 100%': { transform: 'rotate(0deg)' },
          '25%': { transform: 'rotate(-8deg)' },
          '75%': { transform: 'rotate(8deg)' },
        },
        fadeSlideUp: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        skeletonShimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'copilot-breathe': 'copilotBreathe 3.2s ease-in-out infinite',
        'copilot-danger-pulse': 'copilotAlertPulse 1.8s ease-in-out infinite',
        'copilot-wave': 'copilotWave 2.4s ease-in-out infinite',
        'fade-slide-up': 'fadeSlideUp 0.18s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'skeleton-shimmer': 'skeletonShimmer 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
