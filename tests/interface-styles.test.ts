import { describe, expect, it } from 'vitest';
import {
  applyInterfaceStyle,
  chooseInterfaceStyle,
  findInterfaceStyle,
  INTERFACE_STYLES,
  INTERFACE_STYLE_STORAGE_KEY,
  STYLE_SURFACES,
} from '@/lib/theme/interfaceStyles';
import { contrast, findSurfaceTheme, fittedAccent, SURFACE_THEMES } from '@/lib/theme/surfaceThemes';

const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
};

describe('interface styles', () => {
  it('offers the standard look and the four chosen styles, named in both languages', () => {
    expect(INTERFACE_STYLES.map((s) => s.id)).toEqual(['standard', 'scrubs', 'command', 'monitor', 'night']);
    for (const s of INTERFACE_STYLES) {
      expect(s.nameAr && s.nameEn && s.descAr && s.descEn).toBeTruthy();
    }
  });

  it('keeps style colours out of the 20-colour picker but findable by id', () => {
    for (const s of STYLE_SURFACES) {
      expect(SURFACE_THEMES.some((t) => t.id === s.id)).toBe(false);
      expect(findSurfaceTheme(s.id)).toBe(s);
    }
  });

  it('style colours keep text and accents readable', () => {
    for (const s of STYLE_SURFACES) {
      expect(contrast(s.ink, s.card)).toBeGreaterThanOrEqual(7);
      expect(contrast(fittedAccent(s), s.card)).toBeGreaterThanOrEqual(3);
    }
  });

  it('choosing a style saves it with its colours, dark mode and menu', () => {
    const st = memory();
    chooseInterfaceStyle(st, 'command', 'logos_surface_theme', 'ocean');
    expect(st.m.get(INTERFACE_STYLE_STORAGE_KEY)).toBe('command');
    expect(st.m.get('logos_surface_theme')).toBe('style_command');
    expect(st.m.get('logos_theme_mode')).toBe('dark');
    expect(st.m.get('logos_sidebar_pinned')).toBe('0');
    chooseInterfaceStyle(st, 'monitor', 'logos_surface_theme', 'ocean');
    expect(st.m.get('logos_sidebar_pinned')).toBe('1');
  });

  it('going back to standard restores the standard colours, but keeps colours picked by hand', () => {
    const st = memory({ [INTERFACE_STYLE_STORAGE_KEY]: 'night', logos_surface_theme: 'style_night' });
    chooseInterfaceStyle(st, 'standard', 'logos_surface_theme', 'ocean');
    expect(st.m.has(INTERFACE_STYLE_STORAGE_KEY)).toBe(false);
    expect(st.m.get('logos_surface_theme')).toBe('ocean');

    const picked = memory({ [INTERFACE_STYLE_STORAGE_KEY]: 'night', logos_surface_theme: 'sage' });
    chooseInterfaceStyle(picked, 'standard', 'logos_surface_theme', 'ocean');
    expect(picked.m.get('logos_surface_theme')).toBe('sage');
  });

  it('marks the page only for a non-standard style; unknown ids fall back to standard', () => {
    const root = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    applyInterfaceStyle(root, 'monitor');
    expect(root.dataset.uiStyle).toBe('monitor');
    applyInterfaceStyle(root, 'no-such-style');
    expect(root.dataset.uiStyle).toBeUndefined();
    expect(findInterfaceStyle(null).id).toBe('standard');
  });
});
