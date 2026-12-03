'use client';

import React, { useEffect, useState } from 'react';
import { MedicalThemeColorId, UiLanguage } from '@/types/logos';
import { getMedicalTheme } from '@/data/medicalThemes';
import { LogosVisualIdentity } from '@/components/ui/LogosVisualIdentity';

export function MedicalThemeSync({
  themeColorId,
}: {
  themeColorId?: MedicalThemeColorId;
}) {
  useEffect(() => {
    try {
      const theme = getMedicalTheme(themeColorId);
      const root = document.documentElement;
      root.style.setProperty('--specialty-accent', theme.accent);
      root.style.setProperty('--clinic-mint', theme.mint);
      root.style.setProperty('--clinic-sage', theme.sage);
    } catch {
      // تجاهل أخطاء الثيم
    }
  }, [themeColorId]);

  return null;
}

export function LogosSplashScreen({
  language = 'ar',
}: {
  language?: UiLanguage;
  themeColorId?: MedicalThemeColorId;
}) {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 1150);
    const hideTimer = setTimeout(() => setVisible(false), 1550);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050505] transition-opacity duration-500 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center px-6 text-center">
        <LogosVisualIdentity size={118} showText={true} />

        <div className="mt-7 flex items-center gap-2">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          <span className="text-xs font-medium text-slate-400">
            {language === 'ar'
              ? 'جاري تجهيز بيئة العمل السريرية...'
              : 'Initializing clinical workspace...'}
          </span>
        </div>
      </div>
    </div>
  );
}
