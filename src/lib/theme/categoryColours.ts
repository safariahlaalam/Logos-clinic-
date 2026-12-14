// Calendar category colours, worked out from the clinic's theme. Each category
// has a meaning (green for new, warm for "see first"...), so it keeps its family
// of hue; lightness and strength come from the theme's card, and text is adjusted
// until it reads clearly on it.

import type { BoardCategory } from '@/lib/calendar/board';
import { contrast } from './surfaceThemes';

export interface CategoryColour {
  /** Card fill, card text, and the solid mark (dot, edge). */
  bg: string;
  ink: string;
  mark: string;
}

/** OKLCH to sRGB hex, clipped to what a screen can show. */
export function oklch(l: number, c: number, h: number): string {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
  return `#${rgb
    .map((v) => {
      const x = Math.max(0, Math.min(1, v));
      const g = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
      return Math.round(g * 255).toString(16).padStart(2, '0');
    })
    .join('')}`;
}

/** Hue angle (0-360) of a hex colour in OKLab. */
export function hueOf(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
}

const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

const FAMILY: Record<BoardCategory, number> = {
  priority: 27, // red
  new: 152, // green
  follow_up: 245, // blue
  procedure: 60, // amber
  lab: 200, // teal
  mine: 300, // lavender
  google: 115, // lime
};

/** Follow-ups take the theme's own colour when it is a cool one, so the calendar belongs to the theme. */
export function categoryHues(accent: string): Record<BoardCategory, number> {
  const own = hueOf(accent);
  const hues = { ...FAMILY };
  const others = (Object.keys(FAMILY) as BoardCategory[]).filter((k) => k !== 'follow_up').map((k) => FAMILY[k]);
  if (others.every((h) => apart(own, h) >= 28)) hues.follow_up = own;
  return hues;
}

export function categoryColours(theme: { accent: string; card: string; dark: boolean }): Record<BoardCategory, CategoryColour> {
  const hues = categoryHues(theme.accent);
  const out = {} as Record<BoardCategory, CategoryColour>;
  for (const key of Object.keys(hues) as BoardCategory[]) {
    const h = hues[key];
    const strong = key === 'priority' ? 1.35 : 1;
    const bg = theme.dark ? oklch(0.36, 0.062 * strong, h) : oklch(0.93, 0.045 * strong, h);
    let l = theme.dark ? 0.88 : 0.42;
    let ink = oklch(l, theme.dark ? 0.07 : 0.1, h);
    while (contrast(ink, bg) < 5.2 && l > 0.05 && l < 0.99) {
      l += theme.dark ? 0.02 : -0.02;
      ink = oklch(l, theme.dark ? 0.07 : 0.1, h);
    }
    let ml = theme.dark ? 0.74 : 0.58;
    let mark = oklch(ml, 0.14 * strong, h);
    while (contrast(mark, theme.card) < 3 && ml > 0.05 && ml < 0.99) {
      ml += theme.dark ? 0.02 : -0.02;
      mark = oklch(ml, 0.14 * strong, h);
    }
    out[key] = { bg, ink, mark };
  }
  return out;
}
