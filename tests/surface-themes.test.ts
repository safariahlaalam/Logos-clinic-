import { describe, expect, it } from 'vitest';
import { contrast, luminance, SURFACE_THEMES, THEME_VARIABLE_NAMES, themeVariables } from '@/lib/theme/surfaceThemes';

describe('eye-friendly screen themes', () => {
  it('there are 20, with unique ids and names in both languages', () => {
    expect(SURFACE_THEMES).toHaveLength(20);
    expect(new Set(SURFACE_THEMES.map((t) => t.id)).size).toBe(20);
    for (const t of SURFACE_THEMES) expect(t.nameAr && t.nameEn).toBeTruthy();
  });

  it.each(SURFACE_THEMES.map((t) => [t.id, t] as const))('%s: low glare and readable text', (_id, t) => {
    const v = themeVariables(t);
    // No pure white or near-black glare surfaces.
    if (t.dark) expect(luminance(t.bg)).toBeGreaterThan(0.008);
    else expect(luminance(t.card)).toBeLessThan(0.95);
    // Body text: comfortable, not harsh (WCAG AAA 7:1, but under 17:1 on the card).
    expect(contrast(t.ink, t.card)).toBeGreaterThanOrEqual(7);
    expect(contrast(t.ink, t.card)).toBeLessThan(17);
    // Secondary and muted text stay readable (AA) on cards, the page and the subtle fill.
    for (const surface of [t.card, t.bg, v['--clinic-subtle']]) {
      expect(contrast(v['--clinic-secondary'], surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v['--clinic-muted'], surface)).toBeGreaterThanOrEqual(4.5);
    }
    // White text on primary buttons, in normal and hover colours.
    expect(contrast('#ffffff', v['--clinic-accent'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', v['--clinic-accent-hover'])).toBeGreaterThanOrEqual(4.5);
    // The accent used as text (active menu item, links) on cards.
    expect(contrast(v['--clinic-accent'], t.card)).toBeGreaterThanOrEqual(t.dark ? 3 : 4.5);
    // Borders are visible but soft.
    expect(contrast(v['--clinic-border-strong'], t.card)).toBeGreaterThan(1.3);
  });

  it('every theme sets the same variables, so switching themes leaves nothing behind', () => {
    for (const t of SURFACE_THEMES) expect(Object.keys(themeVariables(t))).toEqual(THEME_VARIABLE_NAMES);
  });
});
