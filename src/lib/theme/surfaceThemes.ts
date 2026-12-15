// Screen colour themes for long working hours: soft, low-glare backgrounds
// (no pure white or pure black), calm accents, and text that stays readable.
// Each theme sets the whole surface (background, cards, borders, text), not
// only the accent. Pure functions; applying them to the page is done in
// LogosSplashAndTheme.

import { STYLE_SURFACES } from '@/lib/theme/interfaceStyles';

export interface SurfaceTheme {
  id: string;
  nameAr: string;
  nameEn: string;
  dark: boolean;
  bg: string;
  card: string;
  ink: string;
  accent: string;
}

export const SURFACE_THEMES: SurfaceTheme[] = [
  // Light: warm, low-glare paper tones.
  { id: 'paper', nameAr: 'ورق دافئ', nameEn: 'Warm paper', dark: false, bg: '#eeeae1', card: '#f8f6f0', ink: '#2b2925', accent: '#2f6f66' },
  { id: 'sepia', nameAr: 'سيبيا هادئ', nameEn: 'Soft sepia', dark: false, bg: '#ebe2d2', card: '#f6efe2', ink: '#3a2f25', accent: '#8a4b26' },
  { id: 'sage', nameAr: 'مريمية', nameEn: 'Sage', dark: false, bg: '#e4ebe3', card: '#f1f6f0', ink: '#1f2a22', accent: '#3d6b4a' },
  { id: 'mist', nameAr: 'ضباب أزرق', nameEn: 'Blue mist', dark: false, bg: '#e3eaf0', card: '#f1f5f8', ink: '#1c2833', accent: '#2f5f8a' },
  { id: 'lavender', nameAr: 'لافندر خفيف', nameEn: 'Lavender haze', dark: false, bg: '#e8e6f0', card: '#f5f4f9', ink: '#26233a', accent: '#5b4b8a' },
  { id: 'sand', nameAr: 'رملي', nameEn: 'Sand', dark: false, bg: '#ece6da', card: '#f7f3ea', ink: '#2f2a22', accent: '#7a5a1e' },
  { id: 'stone', nameAr: 'حجري محايد', nameEn: 'Neutral stone', dark: false, bg: '#e6e6e2', card: '#f3f3f0', ink: '#232323', accent: '#475a6b' },
  { id: 'mint', nameAr: 'نعناع هادئ', nameEn: 'Calm mint', dark: false, bg: '#e1ede9', card: '#eff7f4', ink: '#1b2b27', accent: '#23695c' },
  { id: 'peach', nameAr: 'خوخي ناعم', nameEn: 'Soft peach', dark: false, bg: '#f0e6df', card: '#faf3ee', ink: '#352a25', accent: '#9a4a32' },
  { id: 'linen', nameAr: 'كتان وردي', nameEn: 'Rose linen', dark: false, bg: '#eee5e5', card: '#f8f2f2', ink: '#33272a', accent: '#8a3d55' },
  // Dark: deep greys and tints, never pure black; low-blue options for night work.
  { id: 'midnight', nameAr: 'منتصف الليل', nameEn: 'Soft midnight', dark: true, bg: '#1b1f27', card: '#232833', ink: '#e4e7ec', accent: '#2f7299' },
  { id: 'graphite', nameAr: 'غرافيت', nameEn: 'Graphite', dark: true, bg: '#1d1e21', card: '#26282c', ink: '#e4e4e2', accent: '#4f7a99' },
  { id: 'forest', nameAr: 'غابة ليلية', nameEn: 'Night forest', dark: true, bg: '#161f1b', card: '#1e2a25', ink: '#dfe9e3', accent: '#3a7d5e' },
  { id: 'ocean', nameAr: 'محيط ليلي', nameEn: 'Night ocean', dark: true, bg: '#0b1f30', card: '#10293d', ink: '#eef5fb', accent: '#1b78a3' },
  { id: 'amber_night', nameAr: 'كهرماني ليلي (ضوء أزرق أقل)', nameEn: 'Amber night (less blue light)', dark: true, bg: '#211b16', card: '#2a231d', ink: '#ece2d4', accent: '#9a5b1c' },
  { id: 'plum', nameAr: 'برقوقي داكن', nameEn: 'Plum dusk', dark: true, bg: '#1f1a25', card: '#28222f', ink: '#e9e3ee', accent: '#7a5294' },
  { id: 'slate_dusk', nameAr: 'أردوازي مسائي', nameEn: 'Slate dusk', dark: true, bg: '#1b2029', card: '#222934', ink: '#e3e8ef', accent: '#3f6694' },
  { id: 'olive_night', nameAr: 'زيتوني ليلي', nameEn: 'Olive night', dark: true, bg: '#1d1f18', card: '#262920', ink: '#e4e6da', accent: '#5f7232' },
  { id: 'cocoa', nameAr: 'كاكاو', nameEn: 'Cocoa', dark: true, bg: '#221c1a', card: '#2c2523', ink: '#ebe1dc', accent: '#8f5240' },
  { id: 'teal_night', nameAr: 'فيروزي ليلي', nameEn: 'Teal night', dark: true, bg: '#132123', card: '#1a2b2d', ink: '#dcecec', accent: '#2a7a77' },
];

export const SURFACE_THEME_STORAGE_KEY = 'logos_surface_theme';

/** The look the app opens with on a device where nobody has chosen one yet. */
export const DEFAULT_SURFACE_THEME_ID = 'ocean';
const THEME_CHOICE_KEYS = [SURFACE_THEME_STORAGE_KEY, 'logos_theme_mode', 'logos_theme_color', 'logos_theme_palette_v1'];

/** Stores the default look once; any earlier choice (theme, mode or colour) is left alone. */
export function seedDefaultTheme(storage: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  if (THEME_CHOICE_KEYS.some((k) => storage.getItem(k) !== null)) return false;
  storage.setItem(SURFACE_THEME_STORAGE_KEY, DEFAULT_SURFACE_THEME_ID);
  storage.setItem('logos_theme_mode', 'dark');
  return true;
}

/* ------------------------------ colour math ------------------------------ */

const toRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** Mixes b into a by t (0..1). */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

const rgba = (hex: string, alpha: number) => {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * On dark themes the accent is both a button fill (white text on it) and a
 * text colour on dark cards; it is lightened just enough to read on the card.
 */
export function fittedAccent(t: SurfaceTheme): string {
  if (!t.dark) return t.accent;
  for (let k = 0; k <= 0.5; k += 0.01) {
    const c = mix(t.accent, '#ffffff', k);
    if (contrast(c, t.card) >= 3.05) return c;
  }
  return t.accent;
}

/** The full set of CSS variables a theme sets. */
export function themeVariables(t: SurfaceTheme): Record<string, string> {
  const accent = fittedAccent(t);
  const subtle = mix(t.card, t.ink, t.dark ? 0.06 : 0.045);
  const elevated = t.dark ? mix(t.card, t.ink, 0.04) : t.card;
  // Hover darkens on every theme so white button text stays readable.
  const hover = mix(accent, '#000000', t.dark ? 0.12 : 0.16);
  return {
    '--clinic-bg': t.bg,
    '--clinic-card': t.card,
    '--clinic-subtle': subtle,
    '--clinic-elevated': elevated,
    '--clinic-sidebar': t.dark ? mix(t.bg, t.card, 0.5) : t.card,
    '--clinic-border': mix(t.card, t.ink, t.dark ? 0.14 : 0.11),
    '--clinic-border-strong': mix(t.card, t.ink, t.dark ? 0.24 : 0.2),
    '--clinic-ink': t.ink,
    '--clinic-secondary': mix(t.ink, t.card, t.dark ? 0.12 : 0.12),
    '--clinic-muted': mix(t.ink, t.card, t.dark ? 0.22 : 0.2),
    '--clinic-accent': accent,
    '--clinic-accent-hover': hover,
    '--clinic-accent-soft': rgba(accent, t.dark ? 0.2 : 0.13),
    '--clinic-accent-ring': rgba(accent, 0.32),
    '--clinic-mint': rgba(accent, 0.1),
    '--chart-grid': mix(t.card, t.ink, t.dark ? 0.1 : 0.08),
    '--chart-baseline': mix(t.card, t.ink, t.dark ? 0.26 : 0.22),
  };
}

/** Every variable any theme may set, so switching back to the default clears them. */
export const THEME_VARIABLE_NAMES = Object.keys(themeVariables(SURFACE_THEMES[0]));

/** A colour theme from the picker, or the colours of an interface style. */
export const findSurfaceTheme = (id: string | null | undefined) =>
  SURFACE_THEMES.find((t) => t.id === id) ?? STYLE_SURFACES.find((t) => t.id === id);
