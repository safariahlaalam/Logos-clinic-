'use client';

// Screen colours for long working hours. Saved on this device only, so each
// person (and each screen) can pick what is comfortable for their eyes.

import React, { useEffect, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { SURFACE_THEMES, SURFACE_THEME_STORAGE_KEY, themeVariables, type SurfaceTheme } from '@/lib/theme/surfaceThemes';

export function AppearanceSettings({ isAr }: { isAr: boolean }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setCurrent(localStorage.getItem(SURFACE_THEME_STORAGE_KEY));
    read();
    window.addEventListener('logos:theme-changed', read);
    return () => window.removeEventListener('logos:theme-changed', read);
  }, []);

  const choose = (theme: SurfaceTheme | null) => {
    try {
      if (theme) {
        localStorage.setItem(SURFACE_THEME_STORAGE_KEY, theme.id);
        localStorage.setItem('logos_theme_mode', theme.dark ? 'dark' : 'light');
      } else {
        localStorage.removeItem(SURFACE_THEME_STORAGE_KEY);
      }
    } catch {
      /* storage unavailable: the choice lasts until the page reloads */
    }
    setCurrent(theme?.id ?? null);
    window.dispatchEvent(new Event('logos:theme-changed'));
  };

  const groups: Array<[string, SurfaceTheme[]]> = [
    [T('فاتحة', 'Light'), SURFACE_THEMES.filter((t) => !t.dark)],
    [T('داكنة', 'Dark'), SURFACE_THEMES.filter((t) => t.dark)],
  ];

  return (
    <section className="logos-card space-y-4 p-4" data-testid="appearance-settings">
      <div className="flex items-start gap-3">
        <Palette className="mt-0.5 h-5 w-5 shrink-0 text-[var(--clinic-accent)]" />
        <div>
          <h2 className="text-sm font-black text-[var(--clinic-ink)]">{T('ألوان الشاشة المريحة للعين', 'Eye-friendly screen colours')}</h2>
          <p className="mt-0.5 text-xs text-[var(--clinic-secondary)]">
            {T(
              'ألوان هادئة قليلة الوهج للعمل ساعات طويلة. يُحفظ الاختيار على هذا الجهاز فقط، فلكل شخص أن يختار ما يريح عينيه.',
              'Calm, low-glare colours for long working hours. Saved on this device only, so everyone can pick what is easiest on their eyes.'
            )}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => choose(null)}
        aria-pressed={!current}
        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
          !current ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]' : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]'
        }`}
      >
        <span>{T('ألوان LOGOS القياسية (مع زر نهاري/ليلي)', 'Standard LOGOS colours (with the light/dark switch)')}</span>
        {!current && <Check className="h-4 w-4" />}
      </button>

      {groups.map(([label, themes]) => (
        <div key={label} className="space-y-2">
          <h3 className="text-[11px] font-black uppercase tracking-wide text-[var(--clinic-secondary)]">{label}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {themes.map((t) => {
              const v = themeVariables(t);
              const on = current === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => choose(t)}
                  aria-pressed={on}
                  data-theme-id={t.id}
                  className={`overflow-hidden rounded-xl border-2 text-start transition ${on ? 'border-[var(--clinic-accent)] shadow-md' : 'border-transparent hover:border-[var(--clinic-border-strong)]'}`}
                  style={{ background: t.bg }}
                  title={isAr ? t.nameAr : t.nameEn}
                >
                  {/* A small preview of the theme: page, card, text and a button. */}
                  <div className="p-2">
                    <div className="space-y-1 rounded-lg p-2" style={{ background: t.card, border: `1px solid ${v['--clinic-border']}` }}>
                      <div className="h-1.5 w-3/4 rounded-full" style={{ background: t.ink }} />
                      <div className="h-1.5 w-1/2 rounded-full" style={{ background: v['--clinic-muted'] }} />
                      <div className="mt-1.5 h-3 w-10 rounded-md" style={{ background: v['--clinic-accent'] }} />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 px-2 pb-2 text-[11px] font-bold" style={{ color: t.ink }}>
                    <span className="truncate">{isAr ? t.nameAr : t.nameEn}</span>
                    {on && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: v['--clinic-accent'] }} />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
