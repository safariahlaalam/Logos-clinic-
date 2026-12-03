'use client';

import React, { useEffect, useState } from 'react';
import {
  MedicalThemeColorId,
  UiLanguage,
  getMedicalThemeOption,
} from '@/types/logos';
import { LogosVisualIdentity } from '@/components/ui/LogosVisualIdentity';

export function applyMedicalColorVariables(colorId?: MedicalThemeColorId) {
  if (typeof document === 'undefined') return;
  const option = getMedicalThemeOption(colorId);
  const root = document.documentElement;
  root.style.setProperty('--clinic-accent', option.hex);
  root.style.setProperty('--clinic-accent-hover', option.hoverHex);
  root.style.setProperty('--clinic-accent-soft', option.softBg);
}

export function MedicalThemeSync() {
  useEffect(() => {
    const syncAll = () => {
      try {
        const mode = localStorage.getItem('logos_theme_mode');
        const root = document.documentElement;
        if (mode === 'dark') {
          root.classList.add('dark');
        } else {
          root.classList.remove('dark');
        }

        const rawSettings = localStorage.getItem('logos_clinic_settings_v2');
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (parsed?.themeColorId) {
            applyMedicalColorVariables(parsed.themeColorId);
            return;
          }
        }
        const directColor = localStorage.getItem(
          'logos_theme_color'
        ) as MedicalThemeColorId | null;
        applyMedicalColorVariables(directColor || 'teal');
      } catch {
        applyMedicalColorVariables('teal');
      }
    };

    syncAll();
    window.addEventListener('logos:theme-changed', syncAll);
    window.addEventListener('storage', syncAll);
    return () => {
      window.removeEventListener('logos:theme-changed', syncAll);
      window.removeEventListener('storage', syncAll);
    };
  }, []);

  return null;
}

export function LogosSplashScreen({
  language = 'ar',
}: {
  language?: UiLanguage;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const alreadyShown = sessionStorage.getItem('logos_splash_done');
      if (!alreadyShown) {
        setVisible(true);
        const timer = setTimeout(() => {
          setVisible(false);
          sessionStorage.setItem('logos_splash_done', '1');
        }, 800);
        return () => clearTimeout(timer);
      }
    } catch {
      // تجاهل
    }
  }, []);

  if (!visible) return null;

  return (
    <div
      onClick={() => setVisible(false)}
      className="no-print fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950 text-white transition-opacity"
    >
      <LogosVisualIdentity size={72} />
      <h1 className="mt-4 text-2xl font-extrabold tracking-tight" dir="ltr">
        logos clinic
      </h1>
      <p className="mt-1 text-xs text-slate-300">
        {language === 'ar'
          ? 'منظومة الإدارة السريرية المتكاملة'
          : 'From logos software services'}
      </p>
    </div>
  );
}
