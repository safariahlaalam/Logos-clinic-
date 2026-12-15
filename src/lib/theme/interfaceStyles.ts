// Interface styles: a whole look (colours, type, surfaces, side menu and the
// overview clock) chosen in Settings → Appearance. The colours of each style
// are ordinary surface themes, so the colour picker below it still works on
// top of a style. Saved on this device only, like the colour theme.

import type { SurfaceTheme } from '@/lib/theme/surfaceThemes';

export type InterfaceStyleId = 'standard' | 'scrubs' | 'command' | 'monitor' | 'night';

export interface InterfaceStyle {
  id: InterfaceStyleId;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  /** The colours the style opens with; null keeps the current colours. */
  surface: SurfaceTheme | null;
  /** Side menu when the style is chosen: open with names, or a slim icon rail. */
  menu: 'open' | 'rail';
}

/** Colour sets that belong to a style (kept out of the 20-colour picker). */
export const STYLE_SURFACES: SurfaceTheme[] = [
  { id: 'style_scrubs', nameAr: 'غرفة العمليات', nameEn: 'Operating theatre', dark: true, bg: '#0b2a27', card: '#103632', ink: '#ecf7f4', accent: '#1f9e85' },
  { id: 'style_command', nameAr: 'شريط الأوامر', nameEn: 'Command rail', dark: true, bg: '#16181d', card: '#1d2026', ink: '#e9ebef', accent: '#5b6ee8' },
  { id: 'style_monitor', nameAr: 'شاشة المراقبة', nameEn: 'Bedside monitor', dark: true, bg: '#07090c', card: '#0e1217', ink: '#e8edf2', accent: '#1f9d62' },
  { id: 'style_night', nameAr: 'المناوبة الليلية', nameEn: 'Night shift', dark: true, bg: '#1a1613', card: '#231e1a', ink: '#f3e9df', accent: '#b8732c' },
];

const surface = (id: string) => STYLE_SURFACES.find((s) => s.id === id) ?? null;

export const INTERFACE_STYLES: InterfaceStyle[] = [
  {
    id: 'standard',
    nameAr: 'LOGOS القياسي',
    nameEn: 'LOGOS standard',
    descAr: 'المظهر الزجاجي الحالي مع الساعة المضيئة.',
    descEn: 'The current glass look with the glowing clock.',
    surface: null,
    menu: 'open',
  },
  {
    id: 'scrubs',
    nameAr: 'غرفة العمليات',
    nameEn: 'Operating theatre',
    descAr: 'أخضر الأردية الطبية، أسطح صلبة واضحة، خط Alexandria.',
    descEn: 'Scrubs green, solid clear surfaces, Alexandria type.',
    surface: surface('style_scrubs'),
    menu: 'open',
  },
  {
    id: 'command',
    nameAr: 'شريط الأوامر',
    nameEn: 'Command rail',
    descAr: 'قائمة أيقونات نحيفة ومساحة عمل أكبر، كثيف وسريع.',
    descEn: 'A slim icon rail and more room to work; dense and fast.',
    surface: surface('style_command'),
    menu: 'rail',
  },
  {
    id: 'monitor',
    nameAr: 'شاشة المراقبة',
    nameEn: 'Bedside monitor',
    descAr: 'مثل جهاز مراقبة المريض: ألوان القياسات المعروفة، أرقام كبيرة.',
    descEn: 'Like a patient monitor: familiar reading colours, large figures.',
    surface: surface('style_monitor'),
    menu: 'open',
  },
  {
    id: 'night',
    nameAr: 'المناوبة الليلية',
    nameEn: 'Night shift',
    descAr: 'داكن دافئ بلون الكهرمان، ضوء أزرق أقل، عناوين كوفية.',
    descEn: 'Warm amber dark, less blue light, Kufi headings.',
    surface: surface('style_night'),
    menu: 'open',
  },
];

export const INTERFACE_STYLE_STORAGE_KEY = 'logos_interface_style';

export const findInterfaceStyle = (id: string | null | undefined): InterfaceStyle =>
  INTERFACE_STYLES.find((s) => s.id === id) ?? INTERFACE_STYLES[0];

/** Marks the page with the style; CSS in interface-styles.css does the rest. */
export function applyInterfaceStyle(root: HTMLElement, id: string | null | undefined) {
  const style = findInterfaceStyle(id);
  if (style.id === 'standard') delete root.dataset.uiStyle;
  else root.dataset.uiStyle = style.id;
}

/**
 * Saves a style choice with its colours and menu; the caller announces the change.
 * Going back to the standard style also leaves a style's colours, for the standard
 * default; colours picked from the colour picker are kept.
 */
export function chooseInterfaceStyle(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  id: InterfaceStyleId,
  colourKey: string,
  standardColourId: string
) {
  const style = findInterfaceStyle(id);
  if (style.id === 'standard') {
    storage.removeItem(INTERFACE_STYLE_STORAGE_KEY);
    if (STYLE_SURFACES.some((x) => x.id === storage.getItem(colourKey))) {
      storage.setItem(colourKey, standardColourId);
      storage.setItem('logos_theme_mode', 'dark');
    }
    return;
  }
  storage.setItem(INTERFACE_STYLE_STORAGE_KEY, style.id);
  if (style.surface) {
    storage.setItem(colourKey, style.surface.id);
    storage.setItem('logos_theme_mode', style.surface.dark ? 'dark' : 'light');
  }
  storage.setItem('logos_sidebar_pinned', style.menu === 'open' ? '1' : '0');
}
