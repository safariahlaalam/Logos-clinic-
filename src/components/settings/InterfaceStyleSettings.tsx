'use client';

// The interface style picker (Settings → Appearance). A style sets colours,
// type, surfaces, the side menu and the overview clock together; the colour
// picker below can still recolour it. Saved on this device only.

import React, { useEffect, useState } from 'react';
import { Check, LayoutTemplate } from 'lucide-react';
import {
  chooseInterfaceStyle,
  findInterfaceStyle,
  INTERFACE_STYLES,
  INTERFACE_STYLE_STORAGE_KEY,
  type InterfaceStyle,
} from '@/lib/theme/interfaceStyles';
import { DEFAULT_SURFACE_THEME_ID, findSurfaceTheme, SURFACE_THEME_STORAGE_KEY, themeVariables } from '@/lib/theme/surfaceThemes';

/** The typeface each style shows in its preview card. */
const PREVIEW_FONT: Record<InterfaceStyle['id'], string> = {
  standard: 'var(--font-arabic)',
  scrubs: 'var(--font-alexandria)',
  command: 'var(--font-arabic)',
  monitor: 'var(--font-changa)',
  night: 'var(--font-reem)',
};

export function InterfaceStyleSettings({ isAr }: { isAr: boolean }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [current, setCurrent] = useState<InterfaceStyle['id']>('standard');

  useEffect(() => {
    const read = () => {
      try {
        setCurrent(findInterfaceStyle(localStorage.getItem(INTERFACE_STYLE_STORAGE_KEY)).id);
      } catch {
        /* storage unavailable */
      }
    };
    read();
    window.addEventListener('logos:theme-changed', read);
    return () => window.removeEventListener('logos:theme-changed', read);
  }, []);

  const choose = (style: InterfaceStyle) => {
    try {
      chooseInterfaceStyle(localStorage, style.id, SURFACE_THEME_STORAGE_KEY, DEFAULT_SURFACE_THEME_ID);
    } catch {
      /* storage unavailable: the choice lasts until the page reloads */
    }
    setCurrent(style.id);
    window.dispatchEvent(new Event('logos:theme-changed'));
  };

  return (
    <section className="logos-card space-y-4 p-4" data-testid="interface-style-settings">
      <div className="flex items-start gap-3">
        <LayoutTemplate className="mt-0.5 h-5 w-5 shrink-0 text-[var(--clinic-accent)]" />
        <div>
          <h2 className="text-sm font-black text-[var(--clinic-ink)]">{T('نمط الواجهة', 'Interface style')}</h2>
          <p className="mt-0.5 text-xs text-[var(--clinic-secondary)]">
            {T(
              'يغيّر الألوان والخط والأسطح والقائمة الجانبية وساعة العيادة معاً. يُحفظ على هذا الجهاز فقط.',
              'Changes colours, type, surfaces, the side menu and the clinic clock together. Saved on this device only.'
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
        {INTERFACE_STYLES.map((style) => {
          const on = current === style.id;
          // The standard card shows the standard colours, whatever is on screen now.
          const s = style.surface ?? findSurfaceTheme(DEFAULT_SURFACE_THEME_ID) ?? null;
          const v = s ? themeVariables(s) : null;
          const bg = s?.bg ?? 'var(--clinic-bg)';
          const card = s?.card ?? 'var(--clinic-card)';
          const ink = s?.ink ?? 'var(--clinic-ink)';
          const accent = v?.['--clinic-accent'] ?? 'var(--clinic-accent)';
          const border = v?.['--clinic-border'] ?? 'var(--clinic-border)';
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => choose(style)}
              aria-pressed={on}
              data-style-id={style.id}
              className={`overflow-hidden rounded-xl border-2 text-start transition ${
                on ? 'border-[var(--clinic-accent)] shadow-md' : 'border-[var(--clinic-border)] hover:border-[var(--clinic-border-strong)]'
              }`}
              style={{ background: bg }}
            >
              {/* A small picture of the style: menu, a card and a button. */}
              <div className="flex gap-1.5 p-2" style={{ fontFamily: PREVIEW_FONT[style.id] }}>
                <div className="flex w-4 flex-col gap-1 rounded-md p-1" style={{ background: card, border: `1px solid ${border}` }}>
                  <span className="h-1.5 rounded-sm" style={{ background: accent }} />
                  <span className="h-1.5 rounded-sm opacity-40" style={{ background: ink }} />
                  <span className="h-1.5 rounded-sm opacity-40" style={{ background: ink }} />
                </div>
                <div className="flex-1 space-y-1 rounded-md p-2" style={{ background: card, border: `1px solid ${border}` }}>
                  <span className="block text-[15px] font-bold leading-none" style={{ color: ink }}>
                    {isAr ? 'أب 12' : 'Aa 12'}
                  </span>
                  <span className="block h-1.5 w-2/3 rounded-full opacity-50" style={{ background: ink }} />
                  <span className="mt-1 block h-3 w-10 rounded" style={{ background: accent }} />
                </div>
              </div>
              <div className="space-y-0.5 px-2.5 pb-2.5" style={{ color: ink }}>
                <span className="flex items-center justify-between gap-1 text-[12px] font-bold">
                  <span className="truncate">{isAr ? style.nameAr : style.nameEn}</span>
                  {on && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />}
                </span>
                <span className="block text-[11px] leading-snug opacity-75">{isAr ? style.descAr : style.descEn}</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
